package kr.warmsaju.share

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.text.Layout
import androidx.compose.ui.graphics.toArgb
import java.io.OutputStream
import kotlin.math.abs
import kr.warmsaju.data.Person
import kr.warmsaju.data.Report
import kr.warmsaju.data.elementPlain
import kr.warmsaju.ui.LightPalette

/** '밖에서는 …, 속으로는 …'은 쉼표에서 줄을 바꾼다. */
private fun twoLines(line: String) = line.replaceFirst(", ", ",\n")

/** 이어 주는 말 뒤에서, 그중 가운데와 가장 가까운 곳에서 줄을 바꾼다. '돕고 자기 / 이사는'처럼 갈라지지 않게 한다. */
private fun halves(line: String): String {
    val at = Regex("(고|느라|에서|면|다가|까지|,) ").findAll(line).map { it.range.last }.minByOrNull { abs(it - line.length / 2) } ?: return line
    return line.substring(0, at) + "\n" + line.substring(at + 1)
}

/** 대화방에 보낼 한 장. 조심할 흐름, 건강, 나이, 생년월일은 넣지 않는다. */
fun drawShareImage(r: Report, person: Person, hide: Boolean): Bitmap {
    val w = 1080; val h = 1350; val margin = 96f; val inner = (w - margin * 2).toInt()
    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val c = Canvas(bitmap)
    c.drawColor(0xFFF3F3F5.toInt())
    c.drawRoundRect(RectF(40f, 40f, w - 40f, h - 40f), 64f, 64f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFCFCFF.toInt() })
    val center = Layout.Alignment.ALIGN_CENTER
    // 위쪽 글 묶음의 높이를 먼저 재고 남는 자리 가운데에 놓는다.
    val who = layout(if (hide) "나는" else "${person.name}님은", paint(40f, SUB), inner, 1.4f, center)
    val alias = layout(r.alias, paint(96f, ACCENT, true), inner, 1.2f, center)
    val big = layout(if (r.wit.isEmpty()) twoLines(r.line) else halves(r.wit), paint(56f, TITLE, true), inner, 1.4f, center)
    val small = if (r.wit.isEmpty()) null else layout(twoLines(r.line), paint(38f, INK), inner, 1.5f, center)
    val foot = layout("열 가지 가운데 ${if (hide) "나는" else "${person.name}님은"} '${r.alias}'. 너는?\n따뜻한 사주", paint(34f, SUB), inner, 1.4f, center)
    val chart = if (hide) 0f else 380f
    val parts = listOfNotNull(who to 8f, alias to 44f, big to 36f, small?.let { it to 0f })
    val total = parts.sumOf { (l, gap) -> (l.height + gap).toDouble() }.toFloat()
    val bottom = h - 110f - foot.height
    var y = 100f + ((bottom - chart - 40f - 100f - total) / 2).coerceAtLeast(0f)
    fun put(l: android.text.StaticLayout, at: Float) { c.save(); c.translate(margin, at); l.draw(c); c.restore() }
    parts.forEach { (l, gap) -> put(l, y); y += l.height + gap }
    if (!hide) {
        val box = 152f; val gap = 20f; val left = (w - box * 4 - gap * 3) / 2; val top = bottom - chart + 48f
        r.pillars.forEachIndexed { i, p ->
            val mine = p.key == "day"
            c.drawText(mapOf("hour" to "시", "day" to "일 · 나", "month" to "월", "year" to "연").getValue(p.key), left + i * (box + gap) + box / 2, top - 18f, paint(30f, if (mine) ACCENT else SUB, mine).apply { textAlign = Paint.Align.CENTER })
            listOf(Triple(p.stem, p.stemKo, p.stemElement), Triple(p.branch, p.branchKo, p.branchElement)).forEachIndexed { k, (hanja, korean, element) ->
                val x = left + i * (box + gap); val t = top + k * (box + 12f)
                val (ink, fill) = LightPalette.element(element)
                c.drawRoundRect(RectF(x, t, x + box, t + box), 28f, 28f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = if (p.unknown) 0xFFF3F3F5.toInt() else fill.toArgb() })
                fun word(text: String, size: Float, dy: Float) = c.drawText(text, x + box / 2, t + dy, paint(size, SUB).apply { textAlign = Paint.Align.CENTER; if (!p.unknown) color = ink.toArgb() })
                if (p.unknown) word("모름", 34f, 88f) else { word(hanja, 68f, 84f); word("$korean · ${elementPlain(element)}", 32f, 130f) }
            }
        }
    }
    put(foot, bottom + 20f)
    return bitmap
}

fun writeImage(r: Report, person: Person, hide: Boolean, out: OutputStream) {
    val bitmap = drawShareImage(r, person, hide)
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
    bitmap.recycle()
}
