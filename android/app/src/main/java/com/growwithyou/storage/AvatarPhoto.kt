package com.growwithyou.storage

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.io.IOException

private const val AVATAR_SIZE = 256

internal fun readAvatarPhoto(resolver: ContentResolver, uri: Uri): String {
  val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  checkNotNull(resolver.openInputStream(uri)).use { BitmapFactory.decodeStream(it, null, options) }
  require(options.outWidth > 0 && options.outHeight > 0)
  val longest = maxOf(options.outWidth, options.outHeight)
  var sample = 1
  while (longest / sample > AVATAR_SIZE * 2) {
    sample *= 2
  }
  options.inJustDecodeBounds = false
  options.inSampleSize = sample
  val bitmap = checkNotNull(resolver.openInputStream(uri)).use {
    checkNotNull(BitmapFactory.decodeStream(it, null, options))
  }
  try {
    val orientation = readOrientation(resolver, uri)
    val edge = minOf(bitmap.width, bitmap.height)
    val output = minOf(edge, AVATAR_SIZE)
    val left = (bitmap.width - edge) / 2
    val top = (bitmap.height - edge) / 2
    val crop = Rect(left, top, left + edge, top + edge)
    val square = Bitmap.createBitmap(output, output, Bitmap.Config.ARGB_8888)
    try {
      val canvas = Canvas(square)
      canvas.drawColor(Color.WHITE)
      canvas.translate(output / 2f, output / 2f)
      canvas.concat(orientation)
      canvas.translate(-output / 2f, -output / 2f)
      canvas.drawBitmap(bitmap, crop, Rect(0, 0, output, output), Paint(Paint.FILTER_BITMAP_FLAG))
      val jpeg = ByteArrayOutputStream()
      check(square.compress(Bitmap.CompressFormat.JPEG, 86, jpeg))
      return Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP)
    } finally {
      square.recycle()
    }
  } finally {
    bitmap.recycle()
  }
}

private fun readOrientation(resolver: ContentResolver, uri: Uri): Matrix {
  val orientation = try {
    resolver.openInputStream(uri)?.use {
      ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
    }
  } catch (_: IOException) {
    null
  }
  return Matrix().apply {
    when (orientation) {
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> setScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> setScale(1f, -1f)
      ExifInterface.ORIENTATION_ROTATE_90 -> setRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> setRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> setRotate(270f)
      ExifInterface.ORIENTATION_TRANSPOSE -> {
        setRotate(90f)
        postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_TRANSVERSE -> {
        setRotate(-90f)
        postScale(-1f, 1f)
      }
      else -> Unit
    }
  }
}
