package kr.warmsaju

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import kr.warmsaju.data.YearRow
import kr.warmsaju.data.timeLabel
import kr.warmsaju.ui.DarkPalette
import kr.warmsaju.ui.LightPalette
import kr.warmsaju.ui.verdictLook
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LookTest {
    private fun contrast(a: Color, b: Color) = (maxOf(a.luminance(), b.luminance()) + 0.05f) / (minOf(a.luminance(), b.luminance()) + 0.05f)

    @Test fun `순조가 가장 도드라지고 조심은 테두리만 두며 지난 때는 옅은 글자다`() {
        for (p in listOf(LightPalette, DarkPalette)) for (ground in listOf(p.card, p.accentSoft)) {
            fun weight(verdict: String) = contrast(verdictLook(p, verdict).fill.compositeOver(ground), ground)
            assertTrue(weight("순조") > 3f)
            for (v in listOf("조심", "살핌", "무난")) assertEquals(v, 1f, weight(v), 0.01f)
            for (v in listOf("순조", "조심", "살핌", "무난")) {
                val now = verdictLook(p, v); val past = verdictLook(p, v, past = true)
                assertTrue("$v 글자", contrast(now.ink, now.fill.compositeOver(ground)) >= 4.5f)
                assertEquals(Color.Transparent, past.fill); assertEquals(Color.Transparent, past.edge); assertEquals(p.sub, past.ink)
                assertEquals(now.mark, past.mark)
            }
        }
    }

    @Test fun `조심하거나 살필 해의 때는 꼭 정해야 한다면으로 부른다`() {
        fun year(verdict: String) = YearRow("2027년", "돈 쪽 일", "할 일", "2월 4일~4월 4일", "", "", verdict)
        for (v in listOf("조심", "살핌")) { assertEquals("꼭 정해야 한다면", year(v).timeLabel(false)); assertEquals("새로 시작한다면", year(v).timeLabel(true)) }
        for (v in listOf("순조", "무난", "")) { assertEquals("결정하기 좋은 때", year(v).timeLabel(false)); assertEquals("새로 시작하기 좋은 때", year(v).timeLabel(true)) }
    }
}
