package com.growwithyou.storage

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

internal object BackupFile {
  private val marker = byteArrayOf(0x47, 0x57, 0x59, 1)
  private const val SALT_BYTES = 16
  private const val IV_BYTES = 12
  private const val MAX_BYTES = 32 * 1024 * 1024
  private const val COST = 1_300_000

  private fun passwordKey(password: String, salt: ByteArray): SecretKeySpec {
    val chars = password.toCharArray()
    val spec = PBEKeySpec(chars, salt, COST, 256)
    chars.fill('\u0000')
    val bytes = try {
      SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1").generateSecret(spec).encoded
    } finally {
      spec.clearPassword()
    }
    return try {
      SecretKeySpec(bytes, "AES")
    } finally {
      bytes.fill(0)
    }
  }

  fun encrypt(data: String, password: String): ByteArray {
    val random = SecureRandom()
    val salt = ByteArray(SALT_BYTES).also(random::nextBytes)
    val iv = ByteArray(IV_BYTES).also(random::nextBytes)
    val metadata = marker + salt + iv
    val body = JSONObject().put("createdAt", System.currentTimeMillis()).put("data", JSONObject(data))
      .toString().toByteArray(Charsets.UTF_8)
    require(body.size + metadata.size + 16 <= MAX_BYTES)
    return try {
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, passwordKey(password, salt), GCMParameterSpec(128, iv))
      cipher.updateAAD(metadata)
      metadata + cipher.doFinal(body)
    } finally {
      body.fill(0)
    }
  }

  fun decrypt(input: InputStream, password: String): Pair<Long, String> {
    val header = marker.size + SALT_BYTES + IV_BYTES
    val buffer = ByteArrayOutputStream()
    val chunk = ByteArray(8192)
    while (true) {
      val count = input.read(chunk)
      if (count < 0) break
      require(buffer.size() + count <= MAX_BYTES)
      buffer.write(chunk, 0, count)
    }
    val bytes = buffer.toByteArray()
    require(bytes.size >= header + 16 && bytes.copyOfRange(0, marker.size).contentEquals(marker))
    val salt = bytes.copyOfRange(marker.size, marker.size + SALT_BYTES)
    val iv = bytes.copyOfRange(marker.size + SALT_BYTES, header)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, passwordKey(password, salt), GCMParameterSpec(128, iv))
    cipher.updateAAD(bytes, 0, header)
    val plaintext = cipher.doFinal(bytes, header, bytes.size - header)
    return try {
      val payload = JSONObject(String(plaintext, Charsets.UTF_8))
      val data = payload.getJSONObject("data")
      for (table in listOf("babies", "events", "measurements", "plans", "settings")) {
        data.getJSONArray(table)
      }
      payload.getLong("createdAt") to data.toString()
    } finally {
      plaintext.fill(0)
    }
  }
}
