package com.growwithyou.storage

import android.app.Activity
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import java.lang.ref.WeakReference
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class SupplementAlarmActivity : Activity() {
  private var alert: SupplementAlert? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    showAlarm()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    showAlarm()
  }

  private fun showAlarm() {
    val ringing = SupplementAlarms.readAlert(intent)
    if (ringing == null || !SupplementRingingService.isRinging(ringing)) {
      finish()
      return
    }
    alert = ringing
    SupplementRingingService.onAlarmOpened(ringing)
    visible = WeakReference(this)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

    val mint = Color.rgb(201, 230, 210)
    val cream = Color.rgb(255, 241, 206)
    val gold = Color.rgb(239, 193, 112)
    val pine = Color.rgb(16, 40, 33)
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(24), dp(38), dp(24), dp(26))
      background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(0xff192925.toInt(), 0xff192e2b.toInt(), 0xff141f22.toInt()))
    }
    fun text(value: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
      this.text = value
      textSize = size
      setTextColor(color)
      gravity = Gravity.CENTER
      if (bold) setTypeface(typeface, Typeface.BOLD)
    }
    fun addText(value: String, size: Float, color: Int, margin: Int = 0, bold: Boolean = false) {
      root.addView(text(value, size, color, bold), LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(margin) })
    }
    fun stop() {
      SupplementRingingService.dismiss(ringing.id, ringing.token)
      finish()
    }
    fun rounded(fill: Int, radius: Int, stroke: Int) = GradientDrawable().apply {
      setColor(fill)
      cornerRadius = dp(radius).toFloat()
      setStroke(dp(1), stroke)
    }

    addText("伴宝成长 · 补奶闹钟", 14f, mint, bold = true)
    val clock = FrameLayout(this).apply {
      importantForAccessibility = FrameLayout.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
      for (diameter in listOf(124, 99)) {
        addView(View(this@SupplementAlarmActivity).apply {
          background = rounded(0x18EFC170, diameter, 0x55EFC170)
        }, FrameLayout.LayoutParams(dp(diameter), dp(diameter), Gravity.CENTER))
      }
      addView(ImageView(this@SupplementAlarmActivity).apply {
        setImageResource(android.R.drawable.ic_lock_idle_alarm)
        setColorFilter(pine)
        setPadding(dp(19), dp(19), dp(19), dp(19))
        background = rounded(gold, 38, cream)
      }, FrameLayout.LayoutParams(dp(70), dp(70), Gravity.CENTER))
    }
    root.addView(clock, LinearLayout.LayoutParams(dp(124), dp(124)).apply { topMargin = dp(30) })
    val time = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(ringing.at))
    addText(time, 62f, cream, margin = 19, bold = true)
    addText(listOfNotNull("${ringing.baby} 补奶", SupplementAlarms.amountLabel(ringing)).joinToString(" · "),
      24f, cream, margin = 12, bold = true)
    addText("●  持续响铃中", 14f, gold, margin = 14)
    root.addView(LinearLayout(this), LinearLayout.LayoutParams(-1, 0, 1f))
    root.addView(Button(this).apply {
      text = "延后 10 分钟"
      textSize = 14f
      setAllCaps(false)
      setTextColor(gold)
      setPadding(dp(23), 0, dp(23), 0)
      background = rounded(0xff3d4435.toInt(), 24, 0xff8f784c.toInt())
      setOnClickListener { sendBroadcast(SupplementAlarms.snoozeIntent(this@SupplementAlarmActivity, ringing)) }
    }, LinearLayout.LayoutParams(-2, dp(48)))
    val slide = FrameLayout(this).apply {
      background = rounded(0xff2d3839.toInt(), 30, 0xff515f5d.toInt())
      addView(text("向右滑动停止响铃   ›››", 14f, mint, bold = true).apply {
        importantForAccessibility = TextView.IMPORTANT_FOR_ACCESSIBILITY_NO
      }, FrameLayout.LayoutParams(-1, -1))
    }
    slide.addView(SeekBar(this).apply {
      contentDescription = "向右滑动停止响铃"
      progressDrawable = ColorDrawable(Color.TRANSPARENT)
      thumb = sliderThumb(pine)
      setPadding(dp(28), 0, dp(28), 0)
      layoutDirection = View.LAYOUT_DIRECTION_LTR
      var dragging = false
      var blockedTouch = false
      setOnTouchListener { _, event ->
        when (event.actionMasked) {
          MotionEvent.ACTION_DOWN -> {
            blockedTouch = event.x > paddingLeft + dp(32)
            blockedTouch
          }
          MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> blockedTouch.also { blockedTouch = false }
          else -> blockedTouch
        }
      }
      setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
        override fun onStartTrackingTouch(seekBar: SeekBar) { dragging = true }
        override fun onStopTrackingTouch(seekBar: SeekBar) {
          dragging = false
          if (seekBar.progress >= 95) stop() else seekBar.progress = 0
        }
        override fun onProgressChanged(seekBar: SeekBar, progress: Int, fromUser: Boolean) {
          if (!dragging && fromUser && progress >= 95) stop()
        }
      })
    }, FrameLayout.LayoutParams(-1, -1))
    root.addView(slide, LinearLayout.LayoutParams(-1, dp(60)).apply { topMargin = dp(18) })
    setContentView(root)
  }

  private fun sliderThumb(ink: Int) = object : Drawable() {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    override fun getIntrinsicWidth() = dp(46)
    override fun getIntrinsicHeight() = dp(46)
    override fun draw(canvas: Canvas) {
      val x = bounds.exactCenterX()
      val y = bounds.exactCenterY()
      paint.color = 0xfff4f9f3.toInt()
      canvas.drawCircle(x, y, bounds.width() / 2f, paint)
      paint.color = ink
      paint.strokeWidth = dp(2).toFloat()
      paint.strokeCap = Paint.Cap.ROUND
      for (offset in listOf(-dp(4), dp(3))) {
        canvas.drawLine(x + offset - dp(2), y - dp(4), x + offset + dp(2), y, paint)
        canvas.drawLine(x + offset + dp(2), y, x + offset - dp(2), y + dp(4), paint)
      }
    }
    override fun setAlpha(alpha: Int) { paint.alpha = alpha }
    override fun setColorFilter(colorFilter: ColorFilter?) { paint.colorFilter = colorFilter }
    @Suppress("DEPRECATION")
    override fun getOpacity() = PixelFormat.TRANSLUCENT
  }

  private fun dp(value: Int) = (value * resources.displayMetrics.density + 0.5f).toInt()

  override fun onDestroy() {
    if (visible?.get() === this) visible = null
    super.onDestroy()
  }

  companion object {
    private var visible: WeakReference<SupplementAlarmActivity>? = null

    internal fun close(alert: SupplementAlert) {
      visible?.get()?.takeIf { it.alert == alert }?.finish()
    }
  }
}
