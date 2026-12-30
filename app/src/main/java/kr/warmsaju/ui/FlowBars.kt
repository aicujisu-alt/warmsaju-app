package kr.warmsaju.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kr.warmsaju.data.Decade
import kr.warmsaju.data.MonthRow

private val LEVELS = listOf("조심", "살핌", "무난", "순조")
internal fun level(verdict: String) = LEVELS.indexOf(verdict) + 1

/** 막대 하나. label은 아래에 적는 숫자, say는 소리 내어 읽는 말. */
internal data class FlowBar(val label: String, val say: String, val verdict: String, val now: Boolean)

internal fun monthBars(items: List<MonthRow>) = items.map { m -> m.range.substringBefore("월").let { FlowBar(it, "${it}월", m.verdict, m.now) } }

internal fun decadeBars(items: List<Decade>) = items.map { d -> d.head.substringBefore("~").let { FlowBar(it, "${it}세부터", d.verdict, d.now) } }

internal fun spoken(bars: List<FlowBar>) = bars.joinToString(" ") { "${it.say} ${it.verdict.ifEmpty { "표시 없음" }}${if (it.now) ", 지금" else ""}." }

/** 순조·무난·살핌·조심을 높이로 견주는 막대. 색은 순조에만 쓴다. 결정하기 좋은 때는 늘 순조인 달이다. */
@Composable
internal fun FlowBars(bars: List<FlowBar>, modifier: Modifier = Modifier) {
    // 칸이 좁아 글자를 끝까지 키우면 겹친다. 같은 내용이 아래 글과 읽어 주는 말에 있다.
    val density = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(1.3f))) {
        val step = with(LocalDensity.current) { 18.sp.toDp() }
        val small = Type.small.copy(fontSize = 11.sp, lineHeight = 14.sp)
        Row(modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = spoken(bars) }) {
            Column(Modifier.padding(end = 8.dp)) {
                LEVELS.reversed().forEach { Box(Modifier.height(step), Alignment.CenterStart) { Text(it, style = small, color = palette.sub) } }
            }
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    bars.forEach { b ->
                        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                            Box(Modifier.height(step * LEVELS.size), Alignment.BottomCenter) {
                                Box(Modifier.widthIn(max = 24.dp).fillMaxWidth().height(step * level(b.verdict)).clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp)).background(if (b.verdict == "순조") palette.accent else palette.edge))
                            }
                        }
                    }
                }
                Divider()
                Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    bars.forEach { b ->
                        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                            val ink: Color = if (b.now) palette.accent else palette.sub
                            Text(b.label, Modifier.wrapContentWidth(unbounded = true), style = if (b.now) small.copy(fontWeight = FontWeight.Bold) else small, color = ink, maxLines = 1)
                            if (b.now) Text("지금", Modifier.wrapContentWidth(unbounded = true), style = small.copy(fontWeight = FontWeight.Bold), color = ink, maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}
