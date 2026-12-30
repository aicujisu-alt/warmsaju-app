package kr.warmsaju

import kr.warmsaju.data.Block
import kr.warmsaju.data.Span
import kr.warmsaju.ui.groups
import org.junit.Assert.assertEquals
import org.junit.Test

class ReadingTest {
    private fun p(h: String, t: String = "글") = Block.Paragraph(h, listOf(Span(t)))

    @Test fun `소제목이 나오면 새 카드를 연다`() {
        val table = Block.Cards("표", emptyList())
        val blocks = listOf(p("", "가"), p("", "나"), p("힘이 나는 곳"), p("", "다"), table, p("", "라"), p("꼭 알아 두세요"))
        assertEquals(listOf(listOf(0, 1), listOf(2, 3), listOf(4), listOf(5), listOf(6)), groups(blocks).map { g -> g.map { blocks.indexOf(it) } })
    }
}
