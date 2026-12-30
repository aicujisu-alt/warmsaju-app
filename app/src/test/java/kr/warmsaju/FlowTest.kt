package kr.warmsaju

import kr.warmsaju.data.Decade
import kr.warmsaju.data.MonthRow
import kr.warmsaju.ui.FlowBar
import kr.warmsaju.ui.decadeBars
import kr.warmsaju.ui.level
import kr.warmsaju.ui.monthBars
import kr.warmsaju.ui.spoken
import org.junit.Assert.assertEquals
import org.junit.Test

class FlowTest {
    private fun month(range: String, verdict: String, now: Boolean = false) = MonthRow(range, "", "", "", "", verdict, now)
    private val months = listOf(month("12월 7일~1월 4일", "무난", true), month("1월 5일~2월 3일", "조심"), month("2월 4일~3월 5일", "순조"), month("3월 6일~4월 4일", "순조"), month("4월 5일~5월 5일", ""))

    @Test fun `순조가 가장 높고 조심이 가장 낮으며 모르는 때는 비운다`() {
        assertEquals(listOf(4, 3, 2, 1, 0), listOf("순조", "무난", "살핌", "조심", "").map(::level))
    }

    @Test fun `달마다 시작하는 달의 숫자를 적는다`() {
        val bars = monthBars(months)
        assertEquals(listOf("12", "1", "2", "3", "4"), bars.map { it.label })
        assertEquals("12월 무난, 지금. 1월 조심. 2월 순조. 3월 순조. 4월 표시 없음.", spoken(bars))
    }

    @Test fun `10년 흐름은 시작하는 나이를 적는다`() {
        val bars = decadeBars(listOf(Decade("2~11세 · 1981년~", "丁卯", false, "", "", emptyList()), Decade("12~21세 · 1991년~", "戊辰", true, "살핌", "", emptyList())))
        assertEquals(listOf(FlowBar("2", "2세부터", "", false), FlowBar("12", "12세부터", "살핌", true)), bars)
        assertEquals("2세부터 표시 없음. 12세부터 살핌, 지금.", spoken(bars))
    }
}
