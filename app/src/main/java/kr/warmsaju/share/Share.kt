package kr.warmsaju.share

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.text.LineBreakConfig
import android.graphics.text.LineBreaker
import android.os.Build
import android.text.Layout
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextPaint
import android.text.style.StyleSpan
import androidx.core.content.FileProvider
import java.io.File
import java.util.Locale
import java.util.UUID
import kr.warmsaju.data.Span
import kr.warmsaju.ui.firstLetters

private fun shareDir(context: Context) = File(context.cacheDir, "share")

/** 보낸 파일은 받는 앱이 다 읽을 때까지 두었다가, 하루가 지나면 앱을 켤 때 지운다. */
fun cleanShared(context: Context, all: Boolean = false) {
    val yesterday = System.currentTimeMillis() - 24 * 60 * 60 * 1000L
    shareDir(context).listFiles()?.filter { all || it.lastModified() < yesterday }?.forEach { it.deleteRecursively() }
}

/** 이름이 같은 파일이 서로 덮지 않게 매번 새 폴더에 만든다. 파일 이름은 255바이트를 넘지 못해 넉넉히 줄인다. */
fun newSharedFile(context: Context, name: String, extension: String): File {
    val safe = name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_")
    val short = (60 downTo 1).firstNotNullOf { n -> firstLetters(safe, n).takeIf { it.toByteArray().size <= 200 } }
    return File(File(shareDir(context), UUID.randomUUID().toString()).apply { mkdirs() }, short + extension)
}

fun copyToShare(context: Context, file: File): File = file.copyTo(newSharedFile(context, "따뜻한 사주 목록", ".json"))

fun sendFile(context: Context, file: File, mime: String) {
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.share", file)
    val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri(null, uri) // 공유 창이 미리보기를 읽을 수 있게 한다.
    context.startActivity(Intent.createChooser(send, null))
}

// PDF와 이미지는 휴대폰의 글자 크기나 다크 모드와 상관없이 늘 같은 모양으로 그린다.
internal fun paint(size: Float, color: Long, bold: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG or Paint.LINEAR_TEXT_FLAG).apply {
    textSize = size
    this.color = color.toInt()
    typeface = Typeface.create("sans-serif", if (bold) Typeface.BOLD else Typeface.NORMAL)
    textLocale = Locale.KOREA
    // 글꼴이 쉼표와 마침표를 다른 글리프로 바꾸면 PDF에 글자 정보가 남지 않아, 검색과 화면 읽기가 문장 중간에서 끊긴다.
    fontFeatureSettings = "'locl' 0, 'chws' 0, 'calt' 0"
}

internal fun styled(spans: List<Span>): CharSequence = SpannableStringBuilder().apply {
    spans.forEach { s -> val from = length; append(s.t); if (s.b) setSpan(StyleSpan(Typeface.BOLD), from, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }
}

internal fun layout(text: CharSequence, paint: TextPaint, width: Int, spacing: Float = 1.5f, align: Layout.Alignment = Layout.Alignment.ALIGN_NORMAL): StaticLayout =
    StaticLayout.Builder.obtain(text, 0, text.length, paint, width).setAlignment(align).setLineSpacing(0f, spacing).setIncludePad(false)
        .setBreakStrategy(if (align == Layout.Alignment.ALIGN_CENTER) LineBreaker.BREAK_STRATEGY_BALANCED else LineBreaker.BREAK_STRATEGY_HIGH_QUALITY).apply {
            if (Build.VERSION.SDK_INT >= 33) setLineBreakConfig(
                LineBreakConfig.Builder().setLineBreakStyle(LineBreakConfig.LINE_BREAK_STYLE_STRICT).setLineBreakWordStyle(LineBreakConfig.LINE_BREAK_WORD_STYLE_PHRASE).build(),
            )
        }.build()

internal const val INK = 0xFF252528
internal const val TITLE = 0xFF010102
internal const val SUB = 0xFF636368
internal const val ACCENT = 0xFF7A3E8E
internal const val SOFT = 0xFFF3E8F6
