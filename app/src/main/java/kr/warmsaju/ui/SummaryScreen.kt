package kr.warmsaju.ui

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kr.warmsaju.R
import kr.warmsaju.ReportState
import kr.warmsaju.data.Block
import kr.warmsaju.data.Part
import kr.warmsaju.data.PastQuestion
import kr.warmsaju.data.Person
import kr.warmsaju.data.Report
import kr.warmsaju.data.Topic
import kr.warmsaju.share.openCalendar

@Composable
fun SummaryScreen(
    person: Person, state: ReportState, onBack: () -> Unit, onRead: (Int) -> Unit, onEdit: () -> Unit, onDelete: () -> Unit,
    onAnswer: (String, Boolean?) -> Unit, onRetry: () -> Unit, reportForSharing: suspend (Boolean) -> Report,
    onYear: () -> Unit = {}, onTopic: (Topic) -> Unit = {},
) {
    var deleting by rememberSaveable { mutableStateOf(false) }
    var sharing by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val r = (state as? ReportState.Ready)?.report
    // 풀이가 나온 뒤에 목록 상태를 되살린다. 만드는 동안의 짧은 목록에 맞추면 보던 자리를 잃는다.
    val list = if (r == null) rememberLazyListState() else key("ready") { rememberLazyListState() }
    // 표시가 여럿이면 머리말에 한 번만 적는다.
    val spots = r?.variesSpots.orEmpty()
    val each = spots.isEmpty()
    OneScreen(
        title = "${person.name}님", onBack = onBack, listState = list, hideBottomOnScroll = true,
        actions = { OverflowMenu("정보 수정" to onEdit, "삭제" to { deleting = true }, label = "${person.name}님 옵션") },
        header = r?.let {
            {
                Text("${person.name}님은", style = Type.item, color = palette.sub)
                Text(r.alias, Modifier.padding(vertical = 4.dp).semantics { heading() }, style = Type.hero, color = palette.accent, textAlign = TextAlign.Center)
                Text(r.line.replaceFirst(", ", ",\n"), style = Type.opening.copy(lineBreak = LineBreak.Heading), color = palette.title, textAlign = TextAlign.Center)
                if (each && r.lineVaries) VariesTag(Modifier.padding(top = 10.dp))
                if (!each) Text("태어난 시각에 따라 달라지는 곳: ${spots.joinToString(", ")}", Modifier.padding(top = 10.dp), style = Type.small, color = palette.sub, textAlign = TextAlign.Center)
                Topics(r, onYear, onTopic)
            }
        },
        bottom = r?.let {
            {
                // 마무리까지 갔으면 처음으로 돌아간다.
                val at = person.read.takeIf { it < r.chapters - 1 } ?: 0
                PillBar("공유", { sharing = true }, if (at > 0) "이어서 읽기 (${r.partNumber(at)})" else if (person.read > 0) "처음부터 다시 읽기" else "처음부터 읽기") { onRead(at) }
            }
        },
    ) {
        if (r == null) {
            item { if (state is ReportState.Failed) FailedCard(onRetry) else Loading() }
            return@OneScreen
        }
        if (r.notice.isNotEmpty()) item { CardBox(color = palette.accentSoft) { Text(r.notice, style = Type.body, color = palette.title) } }
        item {
            CardBox {
                Rich(r.parts[0].aha)
                if (each && r.parts[0].ahaVaries) VariesTag(Modifier.padding(top = 10.dp))
            }
        }
        item { Bridge("지금은 이런 때예요") }
        item { NowCard(r, each) }
        if (r.past.isNotEmpty()) {
            item { Bridge("지나온 해에도 그랬는지 볼까요?") }
            item { PastCard(r.past, each, person.answers, onAnswer, onEdit) }
        }
        item { Bridge("이 이야기는 아래 ${if (r.pillars.any { it.unknown }) "여섯" else "여덟"} 글자에서 나왔어요") }
        // 접으면 카드가 짧아져 엉뚱한 곳이 보인다. 표가 있던 자리로 돌아온다. 앞에는 머리말, 첫 이야기, 지금 이야기(두 줄)가 있다.
        item { ChartCard(r, onEdit) { scope.launch { list.scrollToItem(4 + (if (r.notice.isEmpty()) 0 else 1) + if (r.past.isEmpty()) 0 else 2) } } }
        item { Bridge("이제 하나씩 읽어 볼까요?") }
        item {
            CardBox(padding = PaddingValues(vertical = 8.dp)) {
                r.parts.forEachIndexed { i, p ->
                    if (i > 0) Box(Modifier.padding(horizontal = 24.dp)) { Divider() }
                    PartRow(r.partTitle(i), p, each, i in person.seen) { onRead(i) }
                }
            }
        }
        item {
            Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(r.closing, style = Type.opening, color = palette.title, textAlign = TextAlign.Center)
                Text("${r.asOf} 기준 풀이\n사주는 오래된 해석 방식이고, 과학으로 확인된 예측은 아니에요.", style = Type.small, color = palette.sub, textAlign = TextAlign.Center)
            }
        }
    }
    if (deleting) DeleteDialog(person, { deleting = false }) { deleting = false; onDelete() }
    if (sharing && r != null) ShareSheet(person, reportForSharing) { sharing = false }
}

/** 궁금한 것부터 볼 수 있게 맨 위에 두는 단추. 새해 화면만 색을 채운다. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Topics(r: Report, onYear: () -> Unit, onTopic: (Topic) -> Unit) {
    FlowRow(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        (listOf("${r.year.year}년" to onYear) + r.topics.map { t -> t.k to { onTopic(t) } }).forEachIndexed { i, (name, go) ->
            Box(Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = go).heightIn(min = 48.dp), Alignment.Center) { ChipLabel(name, i == 0) }
        }
    }
}

@Composable
private fun PartRow(title: String, p: Part, tag: Boolean, seen: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 72.dp).padding(horizontal = 24.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(title, style = Type.label, color = palette.accent)
                if (seen) Icon(painterResource(R.drawable.ic_check), "읽음", Modifier.size(14.dp), tint = palette.accent)
            }
            Text(p.preview, style = Type.item, color = palette.title)
            // 장이 많은 부는 무엇이 들어 있는지도 알린다.
            if (p.sections.size >= 4) Text(p.sections.joinToString(" · ") { it.name }, style = Type.small, color = palette.sub)
            if (tag && p.previewVaries) VariesTag(Modifier.padding(top = 4.dp))
        }
        Icon(painterResource(R.drawable.ic_next), null, Modifier.padding(start = 12.dp).size(16.dp), tint = palette.sub)
    }
}

@Composable
fun Loading() {
    // 금방 끝나면 깜박이지 않게 잠깐 기다렸다 보인다.
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { delay(250); visible = true }
    if (visible) Column(Modifier.fillMaxWidth().padding(top = 120.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        CircularProgressIndicator(color = palette.accent)
        Text("풀이를 만들고 있어요", style = Type.item, color = palette.sub)
    }
}

@Composable
fun FailedCard(onRetry: () -> Unit) {
    CardBox {
        Text("풀이를 만들지 못했어요. 입력한 내용은 그대로 있어요.", style = Type.body, color = palette.title)
        SoftButton("다시 시도", Modifier.padding(top = 16.dp), onRetry)
    }
}

@Composable
private fun NowCard(r: Report, tag: Boolean) {
    val context = LocalContext.current
    var noCalendar by remember { mutableStateOf(false) }
    CardBox {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            r.now.forEach { Text("· $it", style = Type.item, color = palette.body) }
            if (r.nowNote.isNotEmpty()) Text(r.nowNote, Modifier.offset(y = (-6).dp), style = Type.small, color = palette.sub)
            val months = r.parts.flatMap { it.sections }.flatMap { it.blocks }.filterIsInstance<Block.Months>().flatMap { it.items }
            if (months.any { it.verdict.isNotEmpty() }) {
                Text("앞으로 12개월", style = Type.label, color = palette.sub)
                FlowBars(monthBars(months))
                if (months.any { it.verdict.isEmpty() }) Text("빈칸은 태어난 시각을 알아야 말할 수 있는 달이에요.", style = Type.small, color = palette.sub)
            }
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(palette.accentSoft).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = if (r.cal == null) 16.dp else 4.dp)) {
                Text(r.next.replace("월 ", "월\u00A0").replace(". ", ".\n"), style = Type.strong, color = palette.accent)
                // 글자만 있는 버튼이라 안쪽 여백만큼 당겨 위 글과 왼쪽을 맞춘다.
                r.cal?.let { cal -> Box(Modifier.offset(x = (-12).dp)) { TextAction("달력에 담기") { noCalendar = !openCalendar(context, cal, r.asOf) } } }
            }
            if (noCalendar) Text("달력 앱을 찾지 못했어요.", style = Type.small, color = palette.sub)
            if (tag && r.nowVaries) VariesTag()
            Divider()
            Text(if (r.minor) "아이에게 꼭 필요한 기운" else "나에게 꼭 필요한 기운", style = Type.label, color = palette.sub)
            Text(r.need, style = Type.strong, color = palette.title)
            if (r.needWhy.isNotEmpty()) Text(r.needWhy, Modifier.offset(y = (-6).dp), style = Type.small, color = palette.sub)
            Text(r.habit, style = Type.item, color = palette.body)
            if (tag && r.needVaries) VariesTag()
        }
    }
}

/** 지나온 해 맞춰 보기. 근거는 답한 뒤에 보인다 — 먼저 보이면 답을 이끈다. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PastCard(past: List<PastQuestion>, tag: Boolean, answers: Map<String, Boolean>, onAnswer: (String, Boolean?) -> Unit, onEdit: () -> Unit) {
    var at by rememberSaveable { mutableIntStateOf(past.indexOfFirst { it.key !in answers }.coerceAtLeast(0)) }
    val q = past[at.coerceIn(past.indices)]
    val given = answers[q.key]
    var skipped by rememberSaveable { mutableStateOf(false) } // 마지막 질문까지 넘겼다.
    val all = past.mapNotNull { answers[it.key] }
    CardBox(Modifier.animateContentSize(tween(300, easing = OneEasing))) {
        Text("${at + 1} / ${past.size} · ${q.year}", style = Type.label, color = palette.accent)
        Text(q.q, Modifier.padding(top = 6.dp, bottom = 16.dp), style = Type.opening, color = palette.title)
        if (given == null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoftButton("맞아요", Modifier.weight(1f)) { onAnswer(q.key, true) }
            SoftButton("아니에요", Modifier.weight(1f)) { onAnswer(q.key, false) }
        } else {
            Text(if (given) "'맞아요'라고 답하셨어요." else "'아니에요'라고 답하셨어요. 그럴 수 있어요. 여쭤본 까닭은 이래요.", style = Type.strong, color = palette.title)
            Text(q.why, Modifier.padding(top = 4.dp), style = Type.item, color = palette.body)
            Text(q.basis, Modifier.padding(top = 4.dp), style = Type.small, color = palette.sub)
            if (tag && q.varies) VariesTag(Modifier.padding(top = 8.dp))
        }
        if (all.size >= 2 && all.none { it }) {
            Text("지나온 해와는 잘 맞지 않네요. 태어난 시각과 양력·음력을 확인해 보세요. 입력이 맞다면 이 풀이는 가볍게만 봐 주세요.", Modifier.padding(top = 16.dp), style = Type.item, color = palette.title)
            SoftButton("입력 확인", Modifier.padding(top = 12.dp), onEdit)
        } else if (all.size == past.size) Text("답해 주셔서 고마워요. 맞은 개수가 풀이의 정확도를 뜻하지는 않아요.", Modifier.padding(top = 16.dp), style = Type.small, color = palette.sub)
        else if (skipped && given == null) Text("괜찮아요. 답하지 않아도 풀이는 달라지지 않아요.", Modifier.padding(top = 16.dp), style = Type.small, color = palette.sub)
        // 답한 뒤에는 다음으로 가는 쪽을 도드라지게 한다.
        if (given != null && at < past.lastIndex) SoftButton("다음 질문", Modifier.fillMaxWidth().padding(top = 16.dp)) { at++ }
        // 글자만 있는 버튼이라 안쪽 여백만큼 당겨 위 글과 왼쪽을 맞춘다.
        FlowRow(Modifier.fillMaxWidth().padding(top = 8.dp).offset(x = (-12).dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (at > 0) TextAction("이전 질문") { at-- }
            if (given != null) TextAction("답 바꾸기") { onAnswer(q.key, null) }
            else if (!skipped || at < past.lastIndex) TextAction("잘 모르겠어요") { if (at < past.lastIndex) at++ else skipped = true }
        }
    }
}
