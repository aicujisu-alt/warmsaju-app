package kr.warmsaju.ui

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kr.warmsaju.R
import kr.warmsaju.data.Block
import kr.warmsaju.data.Decade
import kr.warmsaju.data.MonthRow
import kr.warmsaju.data.Pair2
import kr.warmsaju.data.Report
import kr.warmsaju.data.YearRow
import kr.warmsaju.data.timeLabel

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReadingScreen(name: String, report: Report, index: Int, onBack: () -> Unit, section: Int = 0, onPart: (Int) -> Unit) = key(index) {
    val part = report.parts[index]
    val last = index == report.parts.lastIndex
    val scope = rememberCoroutineScope()
    // 이어지는 문단은 한 카드에 담고, 표와 연표는 따로 둔다.
    val sections = remember(part) { part.sections.map { it to groups(it.blocks) } }
    val jump = part.sections.size >= 4
    // 머리말과 장 이름 줄(있을 때) 다음부터, 앞선 장들의 제목과 카드를 센다.
    val starts = remember(sections) { sections.indices.map { i -> (if (jump) 2 else 1) + sections.take(i).sumOf { 1 + it.second.size } } }
    val list = rememberLazyListState(if (section > 0) starts[section] else 0)
    val chips = with(LocalDensity.current) { 56.dp.roundToPx() }
    val current by remember(starts) {
        derivedStateOf { list.layoutInfo.visibleItemsInfo.firstOrNull { it.offset + it.size > chips * 2 }?.let { top -> starts.indexOfLast { it <= top.index } } ?: -1 }
    }
    var hanja by rememberSaveable { mutableStateOf(false) } // 한 곳에서 열면 이 부의 표가 모두 근거를 보인다.
    fun go(i: Int) { scope.launch { list.animateScrollToItem(starts[i], -chips) } }
    OneScreen(
        title = part.title, onBack = onBack, subtitle = if (jump && current >= 0) "${report.partNumber(index)} · ${sections[current].first.name}" else "${name}님 · ${report.partNumber(index)}", hideBottomOnScroll = true, listState = list,
        pinned = if (jump) { {
            val row = rememberScrollState()
            LaunchedEffect(current) { if (current >= 0) row.animateScrollTo(row.maxValue * current / sections.lastIndex) } // 지금 장의 이름이 늘 보이게 한다.
            Row(Modifier.fillMaxWidth().horizontalScroll(row).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                sections.forEachIndexed { i, (s, _) -> SectionChip(s.name, i == current) { go(i) } }
            }
        } } else null,
        header = {
            val opening = index > 0 && part.aha.isNotEmpty()
            // 아래에 여는 글이 이어지면 제목도 글과 왼쪽을 맞춘다.
            Text(part.title, (if (opening) Modifier.fillMaxWidth().padding(start = 4.dp) else Modifier).semantics { heading() }, style = Type.hero, color = palette.title, textAlign = if (opening) TextAlign.Start else TextAlign.Center)
            // 첫 부의 여는 글은 요약 맨 위에서 이미 읽었다.
            if (opening) Rich(part.aha, Modifier.fillMaxWidth().padding(start = 4.dp, top = 16.dp), style = Type.opening, color = palette.title)
            if (index > 0 && part.ahaVaries) VariesTag(Modifier.align(if (opening) Alignment.Start else Alignment.CenterHorizontally).padding(start = 4.dp, top = 10.dp))
        },
        bottom = {
            PillBar(
                "이전", if (index > 0) { { onPart(index - 1) } } else null,
                if (last) "요약으로 돌아가기" else "다음: ${report.partTitle(index + 1)}", onRight = if (last) onBack else { { onPart(index + 1) } },
            )
        },
    ) {
        if (jump) item {
            FlowRow(Modifier.padding(horizontal = 24.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                sections.forEachIndexed { i, (s, _) -> SectionChip(s.name, false) { go(i) } }
            }
        }
        sections.forEach { (s, groups) ->
            item {
                Column(Modifier.padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 4.dp)) {
                    if (s.name != part.title) Text(s.name, style = Type.label, color = palette.accent)
                    Text(s.title, Modifier.semantics { heading() }, style = Type.section, color = palette.title)
                    if (s.varies) VariesTag(Modifier.padding(top = 8.dp))
                }
            }
            // 옛 표시는 이름만 늘어놓고, 궁금한 것만 펼쳐 읽는다.
            val signs = s.name == "옛 책에 나오는 표시"
            (if (signs) groups.take(1) else groups).forEach { g -> item { BlockGroup(g, report.minor, hanja) { hanja = !hanja } } }
            if (signs && groups.size > 1) item { CardBox(padding = PaddingValues(vertical = 12.dp)) { groups.drop(1).forEach { SignItem(it.filterIsInstance<Block.Paragraph>()) } } }
        }
        if (part.title == "운을 여는 습관") item { Text("왜 이 기운인지는 맨 뒤 부록 '풀이 근거'에 있어요.", Modifier.padding(horizontal = 24.dp, vertical = 12.dp), style = Type.item, color = palette.sub) }
        if (part.bridge.isNotEmpty()) item { Text(part.bridge, Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 20.dp), style = Type.opening, color = palette.title) }
        if (last) item { Text("${report.asOf} 기준 풀이", Modifier.fillMaxWidth().padding(24.dp), style = Type.small, color = palette.sub) }
    }
}

@Composable
private fun SectionChip(name: String, on: Boolean, onClick: () -> Unit) {
    Box(Modifier.clip(CircleShape).selectable(on, role = Role.Tab, onClick = onClick).heightIn(min = 48.dp), Alignment.Center) {
        ChipLabel(name, on)
    }
}

@Composable
internal fun ChipLabel(name: String, on: Boolean) = Text(
    name, Modifier.clip(CircleShape).background(if (on) palette.accent else palette.card).border(1.dp, if (on) palette.accent else palette.edge, CircleShape).padding(horizontal = 14.dp, vertical = 7.dp),
    style = Type.label, color = if (on) palette.onAccent else palette.accent, maxLines = 1,
)

internal fun groups(blocks: List<Block>): List<List<Block>> = blocks.fold(mutableListOf<MutableList<Block>>()) { out, b ->
    if (b is Block.Paragraph && b.h.isEmpty() && out.lastOrNull()?.last() is Block.Paragraph) out.last().add(b) else out.add(mutableListOf(b))
    out
}

@Composable
private fun BlockGroup(group: List<Block>, minor: Boolean, hanja: Boolean, onHanja: () -> Unit) {
    when (val b = group.first()) {
        is Block.Paragraph -> CardBox {
            group.forEachIndexed { i, p -> ParagraphItem(p as Block.Paragraph, i == 0) }
        }
        is Block.Cards -> CardBox {
            if (b.title.isNotEmpty()) Text(b.title, Modifier.padding(bottom = 8.dp).semantics { heading() }, style = Type.strong, color = palette.title)
            b.items.forEachIndexed { i, c -> if (i > 0) Divider(); CardRow(c) }
        }
        is Block.Decades -> CardBox(padding = PaddingValues(12.dp)) { DecadeList(b.items, hanja, onHanja) }
        is Block.Years -> CardBox(padding = PaddingValues(vertical = 12.dp)) {
            Text(b.title, Modifier.padding(horizontal = 24.dp, vertical = 10.dp).semantics { heading() }, style = Type.strong, color = palette.title)
            if (b.note.isNotEmpty()) Text(b.note, Modifier.padding(horizontal = 24.dp).padding(bottom = 10.dp), style = Type.item, color = palette.body)
            HanjaRow(hanja, onHanja)
            b.items.forEachIndexed { i, y -> YearItem(y, i == 0, minor, hanja) }
        }
        is Block.Months -> CardBox(padding = PaddingValues(12.dp)) {
            Text(b.title, Modifier.padding(horizontal = 12.dp, vertical = 10.dp).semantics { heading() }, style = Type.strong, color = palette.title)
            HanjaRow(hanja, onHanja)
            b.items.forEach { MonthItem(it, hanja) }
        }
    }
}

@Composable
private fun HanjaRow(open: Boolean, onClick: () -> Unit) = ExpandRow(if (open) "한자 근거 접기" else "한자 근거 보기", open, onClick)

@Composable
private fun SignItem(sign: List<Block.Paragraph>) {
    val name = sign.first().h
    var open by rememberSaveable(name) { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().clickable(role = Role.Button) { open = !open }.semantics { stateDescription = if (open) "펼쳐짐" else "접힘" }.animateContentSize(tween(300, easing = OneEasing)).heightIn(min = 56.dp).padding(horizontal = 24.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(name, Modifier.weight(1f), style = Type.strong, color = palette.title)
            Icon(painterResource(R.drawable.ic_down), null, Modifier.size(16.dp).rotate(if (open) 180f else 0f), tint = palette.sub)
        }
        if (open) sign.forEach { if (it.s.isNotEmpty()) Rich(it.s) }
        if (sign.any { it.varies }) VariesTag()
    }
}

@Composable
private fun ParagraphItem(p: Block.Paragraph, first: Boolean) {
    if (p.h.isNotEmpty()) Text(p.h, Modifier.padding(top = if (first) 0.dp else 22.dp).semantics { heading() }, style = Type.strong, color = palette.title)
    if (p.s.isNotEmpty()) Rich(p.s, Modifier.padding(top = if (p.h.isNotEmpty()) 6.dp else if (first) 0.dp else 14.dp))
    if (p.varies) VariesTag(Modifier.padding(top = 8.dp))
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CardRow(c: Pair2) {
    FlowRow(Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(c.k, Modifier.widthIn(min = 96.dp), style = Type.label, color = palette.sub)
        Text(c.v, style = Type.item, color = palette.title)
        if (c.varies) VariesTag()
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DecadeList(items: List<Decade>, hanja: Boolean, onHanja: () -> Unit) {
    val current = items.indexOfFirst { it.now }
    var old by rememberSaveable { mutableStateOf(false) }
    Text("○ 순조  – 무난  △ 살핌  ! 조심\n살핌과 조심은 나쁜 일이 정해졌다는 뜻이 아니라, 한 번 더 살펴보라는 표시예요.", Modifier.padding(12.dp), style = Type.small, color = palette.sub)
    FlowBars(decadeBars(items), Modifier.padding(horizontal = 12.dp))
    HanjaRow(hanja, onHanja)
    if (current > 0) ExpandRow(if (old) "지나온 10년 접기" else "지나온 10년 ${current}개 보기", old) { old = !old }
    items.forEachIndexed { i, d ->
        val past = i < current
        if (past && !old) return@forEachIndexed
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(if (d.now) palette.accentSoft else palette.card).padding(12.dp).semantics(mergeDescendants = true) {},
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            val head = d.head.split(" · ")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                Text(head[0], style = Type.bar, color = if (past) palette.sub else palette.title)
                Text(head[1], style = Type.small, color = palette.sub)
                if (d.verdict.isNotEmpty()) VerdictTag(d.verdict, past)
                if (d.now) Text("지금", style = Type.label, color = palette.accent)
                if (d.varies) VariesTag()
            }
            if (d.s.isNotEmpty()) Rich(d.s, color = if (past) palette.sub else palette.body)
            if (hanja) Text("${d.ganzhi} · ${d.basis}", style = Type.small, color = palette.sub)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun YearItem(y: YearRow, first: Boolean, minor: Boolean, hanja: Boolean) {
    var open by rememberSaveable(y.year) { mutableStateOf(first) }
    Column(
        Modifier.fillMaxWidth().clickable(role = Role.Button) { open = !open }.semantics { stateDescription = if (open) "펼쳐짐" else "접힘" }.animateContentSize(tween(300, easing = OneEasing)).heightIn(min = 64.dp).padding(horizontal = 24.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            FlowRow(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
                Text(y.year, style = Type.strong, color = palette.title)
                if (y.verdict.isNotEmpty()) VerdictTag(y.verdict)
            }
            Icon(painterResource(R.drawable.ic_down), null, Modifier.size(16.dp).rotate(if (open) 180f else 0f), tint = palette.sub)
        }
        Text(y.topic, style = Type.item, color = palette.sub)
        if (open) {
            Text(y.todo, style = Type.body, color = palette.body)
            if (y.`when`.isNotEmpty()) Text("${y.timeLabel(minor)} · ${y.`when`}", style = Type.strong, color = palette.accent)
            if (y.watch.isNotEmpty()) Text("살필 것 · ${y.watch}", style = Type.item, color = palette.body)
            if (hanja) Text(y.basis, style = Type.small, color = palette.sub)
        }
        if (y.varies) VariesTag()
    }
}

@Composable
internal fun MonthItem(m: MonthRow, hanja: Boolean) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(if (m.now) palette.accentSoft else palette.card).padding(horizontal = 12.dp, vertical = 10.dp).semantics(mergeDescendants = true) {},
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(m.range + if (m.now) " · 지금" else "", style = Type.label, color = if (m.past) palette.sub else palette.title)
            Text(m.say, style = Type.item, color = if (m.past) palette.sub else palette.body)
            if (hanja) Text("${m.ganzhi} · ${m.tenGod} · ${m.stage}", style = Type.small, color = palette.sub)
            if (m.varies) VariesTag()
        }
        if (m.verdict.isNotEmpty()) VerdictTag(m.verdict, m.past)
    }
}
