package kr.warmsaju

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.changedToDown
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import kr.warmsaju.share.cleanShared
import kr.warmsaju.share.copyToShare
import kr.warmsaju.share.sendFile
import kr.warmsaju.ui.AboutScreen
import kr.warmsaju.ui.ConfirmDialog
import kr.warmsaju.ui.FailedCard
import kr.warmsaju.ui.HomeScreen
import kr.warmsaju.ui.InputScreen
import kr.warmsaju.ui.Loading
import kr.warmsaju.ui.OneScreen
import kr.warmsaju.ui.ReadingScreen
import kr.warmsaju.ui.SajuTheme
import kr.warmsaju.ui.SummaryScreen
import kr.warmsaju.ui.YearScreen

class MainActivity : ComponentActivity() {
    private val vm by viewModels<AppViewModel>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        cleanShared(this)
        setContent { SajuTheme { Root(vm) } }
    }
}

@Composable
private fun Root(vm: AppViewModel) {
    val people by vm.people.collectAsState()
    val broken by vm.broken.collectAsState()
    val context = LocalContext.current
    val saveFailed by vm.saveFailed.collectAsState()
    val report by vm.report.collectAsState()
    val stack by vm.stack.collectAsState(vm.currentStack)
    val holder = rememberSaveableStateHolder()
    val list = people ?: return // 목록을 읽는 짧은 동안은 바탕만 보인다.
    val screen = stack.last()
    BackHandler(stack.size > 1) { vm.back() }
    // 떠난 화면의 내용은 버린다. 안 그러면 '사주 추가'에 앞 사람 정보가 남아 있다.
    val seen = rememberSaveable { arrayListOf<String>() }
    LaunchedEffect(stack) {
        val open = stack.map(Screen::save).toSet()
        // 한 사람을 보는 동안에는 부마다 읽던 자리를 남겨 둔다.
        val alive = open + seen.filter { it.startsWith("reading/") && "summary/${it.split("/")[1]}" in open }
        (seen.toSet() - alive).forEach(holder::removeState)
        seen.clear(); seen += alive
    }

    // 화면마다 스크롤 위치와 쓰던 내용을 따로 지킨다. 돌아오면 보던 자리다.
    // 버튼이 화면마다 같은 자리에 있어, 화면이 바뀐 직후의 누름은 앞 화면을 두 번 누른 것으로 보고 흘려보낸다.
    Box(Modifier.pointerInput(Unit) {
        awaitPointerEventScope { while (true) awaitPointerEvent(PointerEventPass.Initial).changes.forEach { if (it.changedToDown() && it.uptimeMillis - vm.movedAt < 400) it.consume() } }
    }) { holder.SaveableStateProvider(screen.save()) {
        when (screen) {
            Screen.Home -> {
                HomeScreen(list, broken.isNotEmpty(), { sendFile(context, copyToShare(context, broken.last()), "application/json") }, vm::deleteBroken, { vm.open(Screen.Summary(it.id)) }, vm::add, { vm.open(Screen.Input(it.id)) }, { vm.delete(it.id) }, { vm.open(Screen.About) })
                LaunchedEffect(Unit) { runCatching { vm.engine.warmUp() } } // 미리 켜 둔다. 오류는 풀이를 열 때 알린다.
                LifecycleResumeEffect(Unit) { vm.refreshCards(); onPauseOrDispose {} } // 켜 둔 채 달이 바뀌었으면 카드 글을 새로 만든다.
            }
            Screen.About -> AboutScreen(vm.engine.version, vm::back)
            is Screen.Input -> InputScreen(screen.id, vm.person(screen.id), vm.engine, vm.places, vm::back, vm::save)
            is Screen.Summary, is Screen.Year, is Screen.Reading -> {
                val id = when (screen) { is Screen.Summary -> screen.id; is Screen.Year -> screen.id; else -> (screen as Screen.Reading).id }
                val person = list.find { it.id == id }
                // 목록을 읽지 못했거나 지운 사람이면 빈 화면 대신 홈으로 간다.
                if (person == null) { LaunchedEffect(Unit) { vm.home() }; return@SaveableStateProvider }
                // 다시 켰을 때 날짜가 바뀌었으면 새 날짜로 만든다.
                LifecycleResumeEffect(person) { vm.load(id); onPauseOrDispose {} }
                // 앞서 본 다른 사람의 풀이가 잠깐 비치지 않게 한다.
                val state = report.takeIf { it.id == id } ?: ReportState.Loading(id)
                val ready = state as? ReportState.Ready
                if (screen is Screen.Reading && ready != null) {
                    LaunchedEffect(screen.part) { vm.read(id, screen.part) }
                    ReadingScreen(person.name, ready.report, screen.part, vm::back, screen.section) { vm.replace(Screen.Reading(id, it)) }
                }
                else if (screen is Screen.Year && ready != null) YearScreen(person.name, ready.report, person.kept, vm::back)
                else if (screen !is Screen.Summary) OneScreen("", vm::back) { item { if (state is ReportState.Failed) FailedCard { vm.load(id, retry = true) } else Loading() } }
                else SummaryScreen(
                    person, state, vm::back, { vm.open(Screen.Reading(id, it)) }, { vm.open(Screen.Input(id)) }, { vm.delete(id) },
                    { key, yes -> vm.answer(id, key, yes) }, { vm.load(id, retry = true) },
                    { hide -> vm.reportForSharing(person, hide) },
                    { vm.open(Screen.Year(id)) }, { vm.open(Screen.Reading(id, it.part, it.section)) },
                )
            }
        }
    } }
    if (saveFailed) ConfirmDialog("저장하지 못했어요", "저장 공간을 확인해 주세요. 지금 넣은 내용은 앱을 닫으면 사라져요.", "다시 저장", vm::ignoreSaveFailure, "닫기", danger = false, onConfirm = vm::write)
}
