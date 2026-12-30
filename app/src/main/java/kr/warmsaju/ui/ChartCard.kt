package kr.warmsaju.ui

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kr.warmsaju.R
import kr.warmsaju.data.Check
import kr.warmsaju.data.ElementCount
import kr.warmsaju.data.Pair2
import kr.warmsaju.data.Pillar
import kr.warmsaju.data.Report
import kr.warmsaju.data.elementPlain

/** 여덟 글자 표, 다섯 기운, 확인할 점. 전문 용어는 펼쳐야 나온다. */
@Composable
fun ChartCard(r: Report, onEdit: () -> Unit, onFold: () -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    CardBox(Modifier.animateContentSize(tween(300, easing = OneEasing)), padding = PaddingValues(16.dp)) {
        Pillars(r.pillars, open)
        Elements(r.elements, r.pillars.any { it.unknown })
        r.checks.forEach { CheckItem(it, onEdit) }
        if (open) Column(Modifier.padding(top = 20.dp, start = 8.dp, end = 8.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text(
                if (bigText()) "태어난 해부터 아래로 읽어요. 작은 글씨는 차례로 윗글자와 아랫글자가 '나'와 맺는 관계, 아랫글자에 숨은 글자(지장간), '나'의 힘이 자라고 쉬는 단계(12운성)예요."
                else "표는 오른쪽 태어난 해부터 왼쪽으로 읽어요. 위아래 굵은 글자는 그 자리가 '나'와 맺는 관계예요. 그 밑은 아랫글자에 숨은 글자(지장간), 맨 밑은 '나'의 힘이 자라고 쉬는 단계(12운성)예요.",
                style = Type.small, color = palette.sub)
            Rich(r.meNote, style = Type.item)
            Divider()
            r.terms.forEach { Term(it) }
            Divider()
            Text("계산 근거", Modifier.semantics { heading() }, style = Type.label, color = palette.title)
            r.basis.forEach { Term(it) }
        }
        ExpandRow(if (open) "접기" else "자세히 보기", open) { if (open) onFold(); open = !open }
    }
}

@Composable
fun ExpandRow(label: String, open: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(top = 8.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClick).semantics { stateDescription = if (open) "펼쳐짐" else "접힘" }.heightIn(min = 48.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = Type.label, color = palette.accent)
        Icon(painterResource(R.drawable.ic_down), null, Modifier.padding(start = 6.dp).size(16.dp).rotate(if (open) 180f else 0f), tint = palette.accent)
    }
}

private fun Pillar.spoken(detail: Boolean) = if (unknown) "$label, 모름" else buildString {
    append(label)
    if (key == "day") append(", 나")
    append(". 윗글자 $stemKo, ${elementPlain(stemElement)}. 아랫글자 $branchKo, ${elementPlain(branchElement)}.")
    if (detail) append(" ${if (key == "day") "" else "$stemTenGod, "}$branchTenGod, $stage${if (empty.isEmpty()) "" else ", $empty"}.")
}

@Composable
private fun Pillars(pillars: List<Pillar>, detail: Boolean) {
    // 글자를 많이 키우면 네 칸이 좁아져 기둥마다 한 줄로 바꾼다.
    if (bigText()) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        pillars.reversed().forEach { p ->
            Column(Modifier.fillMaxWidth().mine(p).padding(8.dp).clearAndSetSemantics { contentDescription = p.spoken(detail) }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(p.label + if (p.key == "day") "\n나" else "", Modifier.weight(1f), style = Type.label, color = if (p.key == "day") palette.accent else palette.sub)
                    Glyph(p.stem, p.stemKo, p.stemElement, p.unknown, Modifier.widthIn(min = 84.dp))
                    Glyph(p.branch, p.branchKo, p.branchElement, p.unknown, Modifier.widthIn(min = 84.dp))
                }
                if (detail && !p.unknown) Text(listOf(if (p.key == "day") "나" else p.stemTenGod, p.branchTenGod, p.hidden, p.stage, p.empty).filter { it.isNotEmpty() }.joinToString(" · "), style = Type.small, color = palette.sub)
            }
        }
    } else Row(Modifier.semantics { isTraversalGroup = true }, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        pillars.forEachIndexed { i, p ->
            // 화면은 시·일·월·연 순서지만 읽어 줄 때는 태어난 해부터다.
            Column(
                Modifier.weight(1f).mine(p).padding(vertical = 8.dp, horizontal = 3.dp).clearAndSetSemantics { contentDescription = p.spoken(detail); traversalIndex = -i.toFloat() },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(p.label, style = Type.small, color = if (p.key == "day") palette.accent else palette.sub, textAlign = TextAlign.Center)
                if (p.key == "day") Text("나", style = Type.label, color = palette.accent)
                else Text(if (detail && !p.unknown) p.stemTenGod else "", style = Type.label, color = palette.sub)
                Glyph(p.stem, p.stemKo, p.stemElement, p.unknown, Modifier.fillMaxWidth())
                Glyph(p.branch, p.branchKo, p.branchElement, p.unknown, Modifier.fillMaxWidth())
                if (detail && !p.unknown) {
                    Text(p.branchTenGod, style = Type.label, color = palette.sub)
                    Text(p.hidden, style = Type.small, color = palette.sub, textAlign = TextAlign.Center)
                    Text(p.stage + if (p.empty.isEmpty()) "" else "\n" + p.empty.replace("(", "\n("), style = Type.small, color = palette.sub, textAlign = TextAlign.Center)
                }
            }
        }
    }
}

@Composable
private fun bigText() = LocalDensity.current.fontScale >= 1.5f

@Composable
private fun Modifier.mine(p: Pillar) =
    if (p.key == "day") border(2.dp, palette.accent, RoundedCornerShape(18.dp)) else this

@Composable
private fun Glyph(hanja: String, korean: String, element: String, unknown: Boolean, modifier: Modifier) {
    val (ink, fill) = if (unknown) palette.sub to palette.background else palette.element(element)
    Column(
        modifier.clip(RoundedCornerShape(14.dp)).background(fill).heightIn(min = 76.dp).padding(vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        if (unknown) Text("모름", style = Type.item, color = ink)
        else {
            Text(hanja, style = Type.hanja, color = ink)
            Text("$korean · ${elementPlain(element)}", style = Type.small, color = ink)
        }
    }
}

@Composable
private fun Elements(elements: List<ElementCount>, six: Boolean) {
    val spoken = elements.joinToString(", ") { "${elementPlain(it.name)} ${it.count}" }
    Column(Modifier.padding(top = 20.dp, start = 8.dp, end = 8.dp).clearAndSetSemantics { contentDescription = "다섯 기운. $spoken" }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(if (six) "다섯 기운 (태어난 시를 뺀 여섯 글자)" else "다섯 기운", style = Type.label, color = palette.title)
        elements.forEach { e ->
            val (ink, fill) = palette.element(e.name)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${elementPlain(e.name)}(${e.name})", Modifier.width(72.dp * LocalDensity.current.fontScale.coerceIn(1f, 1.6f)), style = Type.small, color = palette.body)
                Row(Modifier.weight(1f).height(14.dp).clip(CircleShape).background(fill)) {
                    if (e.count > 0) Box(Modifier.weight(e.count.toFloat()).fillMaxHeight().clip(CircleShape).background(ink))
                    if (e.count < 8) Box(Modifier.weight(8f - e.count))
                }
                Text("${e.count}", Modifier.widthIn(min = 28.dp), style = Type.label, color = palette.title, textAlign = TextAlign.End)
            }
        }
    }
}

@Composable
private fun CheckItem(check: Check, onEdit: () -> Unit) {
    var open by rememberSaveable(check.title) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(18.dp)).background(palette.background).clickable(role = Role.Button) { open = !open }.semantics { stateDescription = if (open) "펼쳐짐" else "접힘" }.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("확인할 점 · ${check.title}", Modifier.weight(1f), style = Type.label, color = palette.title)
            Icon(painterResource(R.drawable.ic_down), null, Modifier.size(16.dp).rotate(if (open) 180f else 0f), tint = palette.sub)
        }
        if (open) {
            Text(check.text, style = Type.item, color = palette.body)
            check.options.forEach { o ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(o.label, Modifier.weight(1f), style = Type.small, color = palette.sub)
                    Text(o.ganzhi, style = Type.strong, color = palette.title)
                }
            }
            if (check.edit) SoftButton("태어난 시각 고치기", Modifier.padding(top = 4.dp), onEdit)
        }
    }
}

@Composable
private fun Term(t: Pair2) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.semantics(mergeDescendants = true) {}) {
            Text(t.k, Modifier.width(112.dp * LocalDensity.current.fontScale.coerceIn(1f, 1.4f)), style = Type.small, color = palette.sub)
            Text(t.v, Modifier.weight(1f), style = Type.small, color = palette.body)
        }
        if (t.varies) VariesTag()
    }
}
