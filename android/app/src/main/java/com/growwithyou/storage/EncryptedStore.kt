package com.growwithyou.storage

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import net.zetetic.database.sqlcipher.SQLiteDatabase
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal class EncryptedStore(context: Context) {
  private val databaseFile = File(context.noBackupFilesDir, DATABASE_FILE)
  private val wrappedKey = AtomicFile(File(context.noBackupFilesDir, "care.key"))
  private val keystore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  private var database: SQLiteDatabase? = null
  private var openKey: ByteArray? = null
  private val tables = listOf("babies", "events", "measurements", "plans", "reminders", "settings")

  private fun wrappingKey(create: Boolean): SecretKey {
    (keystore.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
    check(create) { "设备密钥不可用，请使用备份恢复" }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(
        KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setKeySize(256)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .build()
      )
      generateKey()
    }
  }

  private fun databaseKey(): ByteArray {
    if (wrappedKey.baseFile.exists() || File(wrappedKey.baseFile.path + ".bak").exists()) {
      val encrypted = wrappedKey.readFully()
      check(encrypted.size == 60) { "设备密钥文件已损坏" }
      return Cipher.getInstance("AES/GCM/NoPadding").run {
        init(Cipher.DECRYPT_MODE, wrappingKey(false), GCMParameterSpec(128, encrypted, 0, 12))
        doFinal(encrypted, 12, encrypted.size - 12)
      }
    }
    check(!databaseFile.exists()) { "数据库密钥不可用，请使用备份恢复" }
    val key = ByteArray(32).also(SecureRandom()::nextBytes)
    val encrypted = Cipher.getInstance("AES/GCM/NoPadding").run {
      init(Cipher.ENCRYPT_MODE, wrappingKey(true))
      iv + doFinal(key)
    }
    val output = wrappedKey.startWrite()
    try {
      output.write(encrypted)
      wrappedKey.finishWrite(output)
    } catch (error: Exception) {
      wrappedKey.failWrite(output)
      key.fill(0)
      throw error
    }
    return key
  }

  private fun connection(): SQLiteDatabase {
    database?.let { return it }
    System.loadLibrary("sqlcipher")
    val key = databaseKey()
    val db = try {
      SQLiteDatabase.openDatabase(
        databaseFile.absolutePath, key, null,
        SQLiteDatabase.OPEN_READWRITE or SQLiteDatabase.CREATE_IF_NECESSARY,
        { _, _ -> }, null,
      )
    } catch (error: Exception) {
      key.fill(0)
      throw error
    }
    try {
      db.rawQuery("PRAGMA cipher_version", emptyArray<String>()).use { check(it.moveToFirst()) }
      db.setForeignKeyConstraintsEnabled(true)
      check(db.version <= 2) { "此数据库由更新版本创建" }
      if (db.version == 0) {
        transaction(db) {
          db.execSQL("CREATE TABLE babies (id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL)")
          for (table in listOf("events", "measurements", "plans")) {
            db.execSQL(
              "CREATE TABLE $table (id TEXT PRIMARY KEY NOT NULL, baby_id TEXT NOT NULL " +
                "REFERENCES babies(id) ON DELETE CASCADE, payload TEXT NOT NULL)"
            )
            db.execSQL("CREATE INDEX ${table}_baby ON $table(baby_id)")
          }
          db.execSQL("CREATE TABLE settings (id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL)")
          db.version = 1
        }
      }
      if (db.version == 1) {
        transaction(db) {
          db.execSQL(
            "CREATE TABLE reminders (id TEXT PRIMARY KEY NOT NULL, baby_id TEXT NOT NULL " +
              "REFERENCES babies(id) ON DELETE CASCADE, payload TEXT NOT NULL)"
          )
          db.execSQL("CREATE INDEX reminders_baby ON reminders(baby_id)")
          db.version = 2
        }
      }
      openKey = key
      database = db
      return db
    } catch (error: Exception) {
      db.close()
      key.fill(0)
      throw error
    }
  }

  private fun transaction(db: SQLiteDatabase, block: () -> Unit) {
    db.beginTransaction()
    try {
      block()
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun read(): String {
    val db = connection()
    return JSONObject().apply {
      for (table in tables) {
        val items = JSONArray()
        db.rawQuery("SELECT payload FROM $table ORDER BY rowid", emptyArray<String>()).use { cursor ->
          while (cursor.moveToNext()) items.put(JSONObject(cursor.getString(0)))
        }
        put(table, items)
      }
    }.toString()
  }

  private fun upsert(db: SQLiteDatabase, table: String, data: JSONObject) {
    val id = data.getString("id")
    if (table == "babies" || table == "settings") {
      db.execSQL(
        "INSERT INTO $table (id, payload) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
        arrayOf(id, data.toString()),
      )
    } else {
      db.execSQL(
        "INSERT INTO $table (id, baby_id, payload) VALUES (?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET baby_id=excluded.baby_id, payload=excluded.payload",
        arrayOf(id, data.getString("babyId"), data.toString()),
      )
    }
  }

  fun reminders(): List<JSONObject> = buildList {
    connection().rawQuery("SELECT payload FROM reminders", emptyArray<String>()).use { cursor ->
      while (cursor.moveToNext()) add(JSONObject(cursor.getString(0)))
    }
  }

  fun reminder(id: String): JSONObject? = connection()
    .rawQuery("SELECT payload FROM reminders WHERE id = ?", arrayOf(id)).use { cursor ->
      if (cursor.moveToFirst()) JSONObject(cursor.getString(0)) else null
    }

  fun baby(id: String): JSONObject? = connection()
    .rawQuery("SELECT payload FROM babies WHERE id = ?", arrayOf(id)).use { cursor ->
      if (cursor.moveToFirst()) JSONObject(cursor.getString(0)) else null
    }

  fun applyChanges(raw: String): Set<String> {
    val changes = JSONArray(raw)
    val db = connection()
    val reminderIds = mutableSetOf<String>()
    transaction(db) {
      for (index in 0 until changes.length()) {
        val change = changes.getJSONObject(index)
        val table = change.getString("table")
        require(table in tables)
        val id = change.getString("id")
        if (table == "reminders") reminderIds.add(id)
        if (change.has("value")) {
          upsert(db, table, change.getJSONObject("value"))
        } else {
          if (table == "babies") {
            db.rawQuery("SELECT id FROM reminders WHERE baby_id = ?", arrayOf(id)).use { cursor ->
              while (cursor.moveToNext()) reminderIds.add(cursor.getString(0))
            }
          }
          db.execSQL("DELETE FROM $table WHERE id = ?", arrayOf(id))
        }
      }
    }
    return reminderIds
  }

  fun replace(raw: String) {
    val data = JSONObject(raw)
    val db = connection()
    transaction(db) {
      for (table in tables.asReversed()) db.execSQL("DELETE FROM $table")
      for (table in tables) {
        val items = if (table == "reminders" && !data.has(table)) JSONArray() else data.getJSONArray(table)
        for (index in 0 until items.length()) upsert(db, table, items.getJSONObject(index))
      }
    }
  }

  fun clear() {
    close()
    if (databaseFile.exists()) check(SQLiteDatabase.deleteDatabase(databaseFile)) { "无法清除本机数据" }
    wrappedKey.delete()
    keystore.deleteEntry(KEY_ALIAS)
  }

  fun close() {
    database?.close()
    database = null
    openKey?.fill(0)
    openKey = null
  }

  companion object {
    private const val DATABASE_FILE = "care.db"
    private const val KEY_ALIAS = "grow-with-you.database.v1"

    fun exists(context: Context) = File(context.noBackupFilesDir, DATABASE_FILE).exists()
  }
}
