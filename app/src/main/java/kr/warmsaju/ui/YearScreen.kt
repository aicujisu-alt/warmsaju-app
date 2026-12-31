package kr.warmsaju.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import kr.warmsaju.data.CAUTION
import kr.warmsaju.data.Kept
import kr.warmsaju.data.Report
import kr.warmsaju.share.openCalendar

/** 한 해를 한 화면에. 할 일, 판정, 좋은 때, 열두 달 차례다. kept는 지난 해들에 본 글. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun YearScreen(name: String, report: Report, kept: List<Kept>, onBack: () -> Unit) {
    val y = report.year
    val context = LocalContext.current
    var noCalendar by remember { mutableStateOf(false) }
    val hard = y.verdict == "조심" || y.verdict == "살핌"
    OneScreen(
        title = "${y.year}년", onBack = onBack, subtitle = "${name}님",
        header = {
            Text("${y.year}년", Modifier.semantics { heading() }, style = Type.hero, color = palette.title)
            Text(y.note, Modifier.padding(top = 8.dp), style = Type.item, color = palette.sub, textAlign = TextAlign.Center)
        },
    ) {
        item {
            CardBox(color = palette.accentSoft) {
                Text("할 일", Modifier.semantics { heading() }, style = Type.label, color = palette.accent)
                Text(y.todo, Modifier.padding(top = 6.dp), style = Type.opening, color = palette.title)
                if (y.care.isNotEmpty()) Text(y.care, Modifier.padding(top = 10.dp), style = Type.item, color = palette.body)
            }
        }
        if (y.verdict.isNotEmpty() || y.story.isNotEmpty()) item {
            CardBox {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                    Text("어떤 해인가요", Modifier.semantics { heading() }, style = Type.label, color = palette.sub)
                    if (y.verdict.isNotEmpty()) VerdictTag(y.verdict)
                }
                y.story.forEach { Text(it, Modifier.padding(top = 10.dp), style = Type.body, color = palette.body) }
                if (hard) Text(CAUTION, Modifier.padding(top = 10.dp), style = Type.small, color = palette.sub)
                if (y.varies) VariesTag(Modifier.padding(top = 10.dp))
            }
        }
        item {
            CardBox {
                Text(y.lead, Modifier.semantics { heading() }, style = Type.label, color = palette.sub)
                Text(y.`when`.replace("월 ", "월\u00A0"), Modifier.padding(top = 6.dp), style = if (y.cal == null) Type.body else Type.opening, color = if (y.cal == null) palette.body else palette.accent)
                // 글자만 있는 버튼이라 안쪽 여백만큼 당겨 위 글과 왼쪽을 맞춘다.
                y.cal?.let { cal -> Box(Modifier.offset(x = (-12).dp)) { TextAction("달력에 담기") { noCalendar = !openCalendar(context, cal, report.asOf) } } }
                if (noCalendar) Text("달력 앱을 찾지 못했어요.", style = Type.small, color = palette.sub)
                Text(y.honest, Modifier.padding(top = 10.dp), style = Type.small, color = palette.sub)
            }
        }
        item {
            CardBox(padding = PaddingValues(12.dp)) {
                Text("열두 달", Modifier.padding(horizontal = 12.dp, vertical = 10.dp).semantics { heading() }, style = Type.strong, color = palette.title)
                if (y.months.any { it.verdict.isNotEmpty() }) FlowBars(monthBars(y.months), Modifier.padding(start = 12.dp, end = 12.dp, bottom = 10.dp))
                y.months.forEach { MonthItem(it, hanja = false) }
            }
        }
        kept.filter { it.year < y.year }.sortedByDescending { it.year }.forEach { k -> item { KeptCard(k) } }
        item {
            Column(Modifier.fillMaxWidth().padding(24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (y.verdict.isNotEmpty()) Text("이 해의 판정과 할 일은 이 휴대폰에 남겨 뒀다가, 해가 바뀌면 여기에서 다시 보여 드려요.", style = Type.small, color = palette.sub)
                Text("${report.asOf} 기준 풀이", style = Type.small, color = palette.sub)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun KeptCard(k: Kept) {
    val seen = LocalDate.parse(k.seen)
    CardBox {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            Text("${k.year}년에는 이렇게 말했어요", Modifier.semantics { heading() }, style = Type.strong, color = palette.title)
            VerdictTag(k.verdict, past = true)
        }
        if (k.line.isNotEmpty()) Text(k.line, Modifier.padding(top = 8.dp), style = Type.item, color = palette.body)
        Text("할 일 · ${k.todo}", Modifier.padding(top = 6.dp), style = Type.item, color = palette.body)
        if (k.`when`.isNotEmpty()) Text("좋은 때 · ${k.`when`}", Modifier.padding(top = 6.dp), style = Type.item, color = palette.body)
        Text("${seen.year}년 ${seen.monthValue}월 ${seen.dayOfMonth}일에 본 글이에요. 실제로는 어땠는지 견줘 보세요.", Modifier.padding(top = 8.dp), style = Type.small, color = palette.sub)
    }
}
