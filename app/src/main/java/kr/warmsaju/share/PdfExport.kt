package kr.warmsaju.share

import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.text.Layout
import android.text.StaticLayout
import androidx.compose.ui.graphics.toArgb
import java.io.OutputStream
import kr.warmsaju.data.Block
import kr.warmsaju.data.Pair2
import kr.warmsaju.data.Person
import kr.warmsaju.data.Pillar
import kr.warmsaju.data.Report
import kr.warmsaju.data.Span
import kr.warmsaju.data.elementPlain
import kr.warmsaju.data.timeLabel
import kr.warmsaju.ui.LightPalette

// A5. 휴대폰에서 확대하지 않고 읽고, 종이에는 A4 한 장에 두 쪽씩 들어간다.
private const val PAGE_W = 420
private const val PAGE_H = 595
private const val MARGIN = 34f
private const val BOTTOM = PAGE_H - 48f
private const val WIDTH = PAGE_W - 68

private class Cell(val text: String, val width: Float, val size: Float = 10.5f, val color: Long = INK, val bold: Boolean = false)

/** 전체 풀이를 그린다. 문단이 쪽 끝에 걸리면 줄 단위로 나눈다. */
private class Sheet(private val footer: String, private val total: Int) {
    val doc = PdfDocument()
    private var page: PdfDocument.Page? = null
    var number = 0
        private set
    var y = MARGIN
    val canvas get() = page!!.canvas

    init { newPage() }

    fun newPage() {
        finishPage()
        number++
        page = doc.startPage(PdfDocument.PageInfo.Builder(PAGE_W, PAGE_H, number).create())
        y = MARGIN
    }

    private fun finishPage() {
        val p = page ?: return
        val foot = paint(8.5f, SUB)
        p.canvas.drawText(footer, MARGIN, PAGE_H - 26f, foot)
        foot.textAlign = Paint.Align.RIGHT
        p.canvas.drawText("$number / $total", PAGE_W - MARGIN, PAGE_H - 26f, foot)
        doc.finishPage(p)
        page = null
    }

    fun ensure(height: Float) { if (y + height > BOTTOM) newPage() }

    fun text(content: CharSequence, size: Float = 11.5f, color: Long = INK, bold: Boolean = false, before: Float = 9f, keep: Float = 0f, align: Layout.Alignment = Layout.Alignment.ALIGN_NORMAL) {
        if (content.isEmpty()) return
        val l = layout(content, paint(size, color, bold), WIDTH, 1.4f, align)
        y += before
        // 제목이 쪽 끝에 혼자 남지 않게 뒤따를 줄의 자리까지 본다.
        if (keep > 0) ensure(l.height + keep)
        draw(l)
    }

    /** 표의 한 줄. 칸마다 줄이 넘어가면 가장 긴 칸에 맞춘다. */
    fun row(vararg cells: Cell, before: Float = 5f, keep: Float = 0f) {
        val columns = cells.map { layout(it.text, paint(it.size, it.color, it.bold), (it.width - 8).toInt(), 1.35f) }
        val height = columns.maxOf { it.height }.toFloat()
        y += before
        ensure(height + keep)
        var x = MARGIN
        columns.forEachIndexed { i, l ->
            canvas.save(); canvas.translate(x, y); l.draw(canvas); canvas.restore()
            x += cells[i].width
        }
        y += height
    }

    private fun draw(l: StaticLayout) {
        var line = 0
        fun fits(from: Int) = (from until l.lineCount).takeWhile { y + l.getLineBottom(it) - l.getLineTop(from) <= BOTTOM }.size
        while (line < l.lineCount) {
            var n = fits(line)
            // 한 줄만 쪽 끝이나 다음 쪽 처음에 떨어지지 않게 한다.
            if (n < 2 && l.lineCount - line > n) { newPage(); n = fits(line) }
            if (l.lineCount - line - n == 1 && n > 2) n--
            val from = line
            val top = l.getLineTop(from)
            line += n
            val bottom = l.getLineBottom(line - 1)
            canvas.save()
            canvas.translate(MARGIN, y - top)
            canvas.clipRect(0f, top.toFloat(), WIDTH.toFloat(), bottom.toFloat())
            l.draw(canvas)
            canvas.restore()
            y += bottom - top
        }
    }

    fun save(out: OutputStream?) { finishPage(); out?.let(doc::writeTo); doc.close() }
}

private const val VARIES = " (시각에 따라 달라요)"
private fun mark(varies: Boolean) = if (varies) VARIES else ""
private fun verdict(v: String) = when (v) { "" -> ""; "순조" -> "○ 순조"; "살핌" -> "△ 살핌"; "조심" -> "! 조심"; else -> "– $v" }
private fun title(vararg words: String) = words.filter { it.isNotEmpty() }.joinToString(" · ")

/** hide면 이름·생년월일·계산 근거를 뺀다. 그때 r은 이름 없이 다시 계산한 풀이여야 한다. */
fun writePdf(r: Report, person: Person, hide: Boolean, out: OutputStream) {
    // 차례의 쪽 번호와 전체 쪽수를 알려고 한 번 그려 본 뒤, 그 번호를 넣어 다시 그린다.
    val pages = MutableList(r.parts.size + 1) { 1 }
    val draft = drawPdf(r, person, hide, pages, 0)
    draft.save(null)
    drawPdf(r, person, hide, pages, draft.number).save(out)
}

private fun drawPdf(r: Report, person: Person, hide: Boolean, pages: MutableList<Int>, total: Int): Sheet {
    val s = Sheet((if (hide) "" else "${person.name}님 · ") + "따뜻한 사주 · ${r.asOf} 기준", total)
    val center = Layout.Alignment.ALIGN_CENTER
    s.text(if (hide) "사주 풀이" else "${person.name}님의 사주 풀이", 13f, SUB, before = 12f, align = center)
    s.text(r.alias, 26f, ACCENT, true, 4f, align = center)
    s.text(r.line + mark(r.lineVaries), 13f, TITLE, true, 4f, align = center)
    if (!hide) s.text("${person.birthText} · ${person.timeText}" + (person.place?.let { " · $it" } ?: ""), 9.5f, SUB, before = 6f, align = center)
    pillars(s, r)
    s.text("다섯 기운" + (if (r.pillars.any { it.unknown }) " (태어난 시를 뺀 여섯 글자)" else "") + " · " + r.elements.joinToString("  ") { "${elementPlain(it.name)}(${it.name}) ${it.count}" }, before = 10f, align = center)
    if (r.notice.isNotEmpty()) s.text(r.notice, bold = true, before = 12f)
    heading(s, "지금은 이런 때예요")
    r.now.forEach { s.text("· $it" + mark(r.nowVaries)) }
    s.text(r.nowNote, 10f, SUB, before = 3f)
    s.text(r.next + mark(r.nowVaries), color = ACCENT, bold = true)
    s.text("꼭 필요한 기운: ${r.need}. " + listOf(r.needWhy, r.habit).filter { it.isNotEmpty() }.joinToString(" ") + mark(r.needVaries))
    r.checks.filter { !hide || it.options.isEmpty() }.forEach { c ->
        subheading(s, "확인할 점 · ${c.title}")
        s.text(c.text.replace(Regex(" [^.]*'정보 수정'[^.]*\\."), "")) // 앱에서 누를 곳을 알리는 문장은 종이에 싣지 않는다.
        c.options.forEach { s.text("${it.label}: ${it.ganzhi}", before = 2f) }
    }
    if (r.past.isNotEmpty()) heading(s, "지나온 해에도 그랬는지 볼까요?")
    r.past.forEach { q ->
        subheading(s, q.year + mark(q.varies))
        s.text(q.q, color = TITLE, before = 3f)
        s.text(q.why, before = 3f)
        s.text(q.basis, 10f, SUB, before = 2f)
    }
    val detail = "부록 · ${if (r.pillars.any { it.unknown }) "여섯" else "여덟"} 글자 자세히"
    heading(s, "차례")
    r.parts.forEachIndexed { i, p ->
        s.row(Cell(r.partTitle(i), WIDTH - 40f, color = TITLE, bold = true), Cell("${pages[i]}쪽", 40f, color = SUB), before = 7f, keep = 16f)
        s.row(Cell(p.preview + mark(p.previewVaries), WIDTH - 40f, 10f, SUB), before = 1f)
    }
    s.row(Cell(detail, WIDTH - 40f, color = TITLE, bold = true), Cell("${pages.last()}쪽", 40f, color = SUB), before = 7f)
    fun start(i: Int, title: String) {
        // 짧은 부는 이어 붙이고, 쪽이 반 넘게 찼으면 새 쪽에서 시작한다.
        if (s.y > PAGE_H * 0.5f) s.newPage() else s.y += 30f
        pages[i] = s.number
        s.text(title, 20f, ACCENT, true, 0f)
    }
    r.parts.forEachIndexed { i, p ->
        start(i, r.partTitle(i))
        if (p.aha.isNotEmpty()) s.text(styled(p.aha + Span(mark(p.ahaVaries))), 12.5f, TITLE, before = 8f)
        p.sections.forEach { sec ->
            heading(s, sec.title + mark(sec.varies), if (sec.name == p.title) "" else sec.name)
            sec.blocks.forEach { block(s, it, r.minor) }
        }
        if (p.bridge.isNotEmpty()) s.text(p.bridge, 12.5f, TITLE, before = 18f)
        if (i == r.chapters - 1) s.text(r.closing, 13f, TITLE, true, 24f, align = center)
    }
    start(r.parts.size, detail)
    details(s, r)
    if (!hide) {
        heading(s, "계산 근거")
        r.basis.forEach { term(s, it) }
    }
    return s
}

private fun term(s: Sheet, t: Pair2) = s.row(Cell(t.k, 112f, 9.5f, SUB), Cell(t.v + mark(t.varies), WIDTH - 112f, 9.5f), before = 3f)

/** 앱에서 여덟 글자 표의 '자세히 보기'를 펼치면 나오는 내용. */
private fun details(s: Sheet, r: Report) {
    s.text("표는 오른쪽 태어난 해부터 왼쪽으로 읽어요. '관계'는 그 글자가 '나'와 맺는 관계, '숨은 글자'는 아랫글자에 들어 있는 글자(지장간), '힘의 단계'는 '나'의 힘이 자라고 쉬는 단계(12운성)예요.", 10f, SUB)
    s.y += 6f
    fun line(name: String, bold: Boolean = false, value: (Pillar) -> String) =
        s.row(Cell(name, 80f, 9.5f, SUB), *r.pillars.map { Cell(value(it), 68f, if (bold) 11.5f else 10f, bold = bold) }.toTypedArray())
    line("") { it.label + if (it.key == "day") "(나)" else "" }
    line("글자", true) { if (it.unknown) "모름" else "${it.stem}${it.branch} ${it.stemKo}${it.branchKo}" }
    line("윗글자 관계") { if (it.unknown) "" else it.stemTenGod }
    line("아랫글자 관계") { if (it.unknown) "" else it.branchTenGod }
    line("숨은 글자") { if (it.unknown) "" else it.hidden }
    line("힘의 단계") { if (it.unknown) "" else it.stage }
    if (r.pillars.any { !it.unknown && it.empty.isNotEmpty() }) line("빈자리(공망)") { if (it.unknown) "" else it.empty.replace("(", "\n(") }
    s.text(styled(r.meNote), before = 14f)
    s.y += 6f
    r.terms.forEach { term(s, it) }
}

private fun heading(s: Sheet, title: String, over: String = "") {
    s.y += 16f
    if (over.isNotEmpty()) s.text(over, 9.5f, SUB, true, 0f, keep = 90f)
    s.text(title, 14.5f, TITLE, true, if (over.isEmpty()) 0f else 3f, keep = 60f)
}

private fun subheading(s: Sheet, title: String) = s.text(title, 11f, TITLE, true, 14f, keep = 60f)

private fun block(s: Sheet, b: Block, minor: Boolean) {
    when (b) {
        is Block.Paragraph -> {
            if (b.h.isNotEmpty()) subheading(s, b.h)
            if (b.s.isNotEmpty()) s.text(styled(b.s + Span(mark(b.varies))), before = if (b.h.isNotEmpty()) 4f else 9f)
        }
        is Block.Cards -> {
            if (b.title.isNotEmpty()) subheading(s, b.title)
            b.items.forEach { s.row(Cell(it.k, 96f, color = SUB), Cell(it.v + mark(it.varies), WIDTH - 96f)) }
        }
        is Block.Decades -> b.items.forEach { d ->
            subheading(s, title(d.head.substringBefore(" · "), verdict(d.verdict), if (d.now) "지금" else "") + mark(d.varies))
            if (d.s.isNotEmpty()) s.text(styled(d.s), before = 3f)
            s.text((listOf(d.ganzhi, d.basis) + d.head.split(" · ").drop(1)).joinToString(" · "), 10f, SUB, before = 2f)
        }
        is Block.Years -> {
            subheading(s, b.title)
            s.text(b.note, before = 3f)
            b.items.forEach { y ->
                subheading(s, title(y.year, verdict(y.verdict), y.topic) + mark(y.varies))
                s.text(y.todo, before = 3f)
                if (y.`when`.isNotEmpty()) s.row(Cell(y.timeLabel(minor), 96f, color = SUB), Cell(y.`when`, WIDTH - 96f, color = ACCENT, bold = true), before = 3f)
                if (y.watch.isNotEmpty()) s.row(Cell("살필 것", 96f, color = SUB), Cell(y.watch, WIDTH - 96f), before = 3f)
                s.text(y.basis, 10f, SUB, before = 2f)
            }
        }
        is Block.Months -> {
            subheading(s, b.title)
            b.items.forEach { m ->
                s.row(Cell(m.range + if (m.now) " · 지금" else "", 118f, 10f), Cell(verdict(m.verdict), 54f, 10f, TITLE, true), Cell(m.say + mark(m.varies), WIDTH - 172f, 10f), before = 7f, keep = 14f)
                s.row(Cell("", 172f), Cell("${m.ganzhi} · ${m.tenGod} · ${m.stage}", WIDTH - 172f, 9.5f, SUB), before = 1f)
            }
        }
    }
}

private fun pillars(s: Sheet, r: Report) {
    val box = 62f; val gap = 10f
    val left = (PAGE_W - (box * 4 + gap * 3)) / 2
    s.y += 16f
    r.pillars.forEachIndexed { i, p ->
        val x = left + i * (box + gap); val mid = x + box / 2
        val label = paint(9f, if (p.key == "day") ACCENT else SUB, p.key == "day").apply { textAlign = Paint.Align.CENTER }
        s.canvas.drawText(p.label + if (p.key == "day") "(나)" else "", mid, s.y + 9f, label)
        listOf(Triple(p.stem, p.stemKo, p.stemElement), Triple(p.branch, p.branchKo, p.branchElement)).forEachIndexed { k, (hanja, korean, element) ->
            val top = s.y + 16f + k * (box + 6f)
            val (ink, fill) = LightPalette.element(element)
            val back = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = if (p.unknown) 0xFFF3F3F5.toInt() else fill.toArgb() }
            s.canvas.drawRoundRect(RectF(x, top, x + box, top + box), 10f, 10f, back)
            if (p.unknown) s.canvas.drawText("모름", mid, top + box / 2 + 4f, paint(11f, SUB).apply { textAlign = Paint.Align.CENTER })
            else {
                s.canvas.drawText(hanja, mid, top + 34f, paint(26f, INK).apply { textAlign = Paint.Align.CENTER; color = ink.toArgb() })
                s.canvas.drawText("$korean · ${elementPlain(element)}", mid, top + 52f, paint(9f, INK).apply { textAlign = Paint.Align.CENTER; color = ink.toArgb() })
            }
        }
    }
    s.y += 16f + box * 2 + 6f
}
