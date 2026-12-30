package kr.warmsaju.ui

import android.content.res.Configuration
import android.os.Build
import android.view.ContextThemeWrapper
import android.view.LayoutInflater
import android.view.ViewGroup
import android.widget.EditText
import android.widget.NumberPicker
import android.widget.TimePicker
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.children
import androidx.core.widget.doAfterTextChanged
import java.text.BreakIterator
import java.time.DateTimeException
import java.time.LocalDate
import java.time.Period
import java.util.Locale
import kotlin.math.abs
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kr.warmsaju.KOREA
import kr.warmsaju.R
import kr.warmsaju.data.BirthHour
import kr.warmsaju.data.LunarYear
import kr.warmsaju.data.Person
import kr.warmsaju.data.Place
import kr.warmsaju.data.SajuEngine
import kr.warmsaju.data.clockText
import kr.warmsaju.data.search

/** 생년월일 여덟 자리를 살핀 결과. solar가 있으면 쓸 수 있는 날짜다. */
data class BirthCheck(val solar: LocalDate? = null, val leapPossible: Boolean = false, val error: String? = null)

fun checkBirth(digits: String, lunar: Boolean, leap: Boolean, lunarYear: LunarYear?, today: LocalDate): BirthCheck {
    if (digits.length == 6) return BirthCheck(error = "태어난 해를 네 자리로 적어 주세요. 예: 1958년 3월 12일은 19580312")
    if (digits.length < 8) return BirthCheck(error = "태어난 날을 여덟 자리로 적어 주세요. 예: 19900505")
    val y = digits.take(4).toInt(); val m = digits.substring(4, 6).toInt(); val d = digits.drop(6).toInt()
    if (y !in 1900..today.year) return BirthCheck(error = "1900년부터 ${today.year}년 사이로 적어 주세요.")
    if (m !in 1..12) return BirthCheck(error = "달은 1월부터 12월까지예요.")
    if (!lunar) return try {
        val date = LocalDate.of(y, m, d)
        if (date.isAfter(today)) BirthCheck(error = "아직 오지 않은 날이에요. 날짜를 다시 확인해 주세요.") else BirthCheck(solar = date)
    } catch (_: DateTimeException) {
        BirthCheck(error = "${y}년 ${m}월에는 ${d}일이 없어요. 날짜를 다시 확인해 주세요.")
    }
    val info = lunarYear ?: return BirthCheck()
    val possible = info.leapMonth == m
    val last = if (leap && possible) info.leapDays else info.days[m - 1]
    if (d !in 1..last) return BirthCheck(leapPossible = possible, error = "${y}년 음력 ${if (leap && possible) "윤" else ""}${m}월은 ${last}일까지예요. 날짜를 다시 확인해 주세요.")
    return BirthCheck(leapPossible = possible)
}

/** 고른 시의 가운데 시각을 바뀐 날짜의 목록에서 다시 찾는다. 자정을 넘어 날짜가 갈리면 null이다. */
fun sameHour(hours: List<BirthHour>, name: String, at: Int): Int? =
    hours.filter { it.name == name }.map { it.at }.minByOrNull { abs(it - at) }?.takeIf { abs(it - at) <= 150 }


@Composable
fun InputScreen(id: String, original: Person?, engine: SajuEngine, places: List<Place>, onCancel: () -> Unit, onSave: (Person) -> Unit) {
    // 쓰던 내용은 화면을 돌리거나 앱이 정리돼도 남는다.
    var name by rememberSaveable { mutableStateOf(original?.name.orEmpty()) }
    var gender by rememberSaveable { mutableStateOf(original?.gender) }
    var lunar by rememberSaveable { mutableStateOf(original?.lunar ?: false) }
    var leap by rememberSaveable { mutableStateOf(original?.leap ?: false) }
    var digits by rememberSaveable { mutableStateOf(original?.let { "%04d%02d%02d".format(it.year, it.month, it.day) }.orEmpty()) }
    var hour by rememberSaveable { mutableStateOf(original?.hour) }
    var minute by rememberSaveable { mutableStateOf(original?.minute) }
    var timeUnknown by rememberSaveable { mutableStateOf(original != null && original.hour == null) }
    var place by rememberSaveable { mutableStateOf(original?.place) }
    var longitude by rememberSaveable { mutableStateOf(original?.longitude) }
    var placeUnknown by rememberSaveable { mutableStateOf(original != null && original.longitude == null) }
    var marital by rememberSaveable { mutableStateOf(original?.marital) }
    var children by rememberSaveable { mutableStateOf(original?.children) }
    var work by rememberSaveable { mutableStateOf(original?.work) }
    var tried by rememberSaveable { mutableStateOf(false) }
    var birthLeft by rememberSaveable { mutableStateOf(false) } // 생년월일 칸을 한 번 떠났다.
    var range by rememberSaveable { mutableStateOf("") } // 두 시간 단위로 골랐으면 그 이름
    var pickingTime by rememberSaveable { mutableStateOf(false) }
    var pickingPlace by rememberSaveable { mutableStateOf(false) }

    val today = remember { LocalDate.now(KOREA) }
    val year = digits.take(4).toIntOrNull()?.takeIf { digits.length == 8 && it in 1900..today.year }
    var engineFailed by remember { mutableStateOf(false) }
    suspend fun <T> ask(call: suspend () -> T): T? = try {
        call()
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        engineFailed = true
        null
    }
    val lunarYear by produceState<LunarYear?>(null, lunar, year) { value = null; if (lunar && year != null) value = ask { engine.lunarYear(year) } }
    val check = checkBirth(digits, lunar, leap, lunarYear, today)
    val useLeap = lunar && leap && check.leapPossible
    // 음력은 엔진이 바꿔 준 양력 날짜를 보여 주고, 그 날짜로 미래인지 다시 본다.
    val converted by produceState<LocalDate?>(null, digits, lunar, useLeap, lunarYear, check.error) {
        value = null
        if (lunar && check.error == null && lunarYear != null)
            value = ask { engine.toSolar(digits.take(4).toInt(), digits.substring(4, 6).toInt(), digits.drop(6).toInt(), useLeap).let { LocalDate.of(it.year, it.month, it.day) } }
    }
    val solar = if (lunar) converted else check.solar
    val future = solar?.isAfter(today) == true
    val age = solar?.let { Period.between(it, today).years }
    // 서머타임과 지역에 따라 시마다 시계 시각이 다르다. 날짜나 곳이 바뀌면 다시 묻고, 날짜를 아직 모르면 평소의 날로 본다.
    val hours by produceState<List<BirthHour>?>(null, solar, longitude) { value = null; value = ask { engine.hours(solar ?: LocalDate.of(2000, 1, 1), longitude) } }
    // 두 시간 단위로 골랐으면 고른 시를 지킨다.
    val picked = hour?.let { it * 60 + (minute ?: 0) }
    val time = hours.let { if (picked == null || range.isEmpty() || it == null) picked else sameHour(it, range, picked) }

    val nameError = if (name.isBlank()) "성명을 적어 주세요." else null
    val genderError = if (gender == null) "성별을 골라 주세요." else null
    val birthError = check.error ?: if (future) "아직 오지 않은 날이에요. 날짜를 다시 확인해 주세요." else if (lunar && engineFailed) "음력 날짜를 확인하지 못했어요. 앱을 닫았다가 다시 열어 주세요." else null
    val timeError = if (time == null && !timeUnknown) "시각을 고르거나 '시각을 몰라요'를 눌러 주세요." else null
    val placeError = if (longitude == null && !placeUnknown) "태어난 곳을 골라 주세요." else null
    val errors = listOf(nameError, genderError, birthError, timeError, placeError)
    val birthShown = birthError.takeIf { tried || digits.length == 8 || birthLeft && digits.isNotEmpty() }
    val first = errors.indexOfFirst { it != null } // 화면을 읽어 주는 동안에는 첫 오류만 소리로 알린다.

    val list = rememberLazyListState()
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val nameFocus = remember { FocusRequester() }
    val birthFocus = remember { FocusRequester() }
    var wasInBirth by remember { mutableStateOf(false) }

    // 적은 내용이 있으면 나가기 전에 한 번 묻는다. 키보드가 닫힌 줄 모르고 '뒤로'를 누르기 쉽다.
    var leaving by rememberSaveable { mutableStateOf(false) }
    val written = listOf(name, gender, lunar, leap, digits, hour, minute, timeUnknown, place, placeUnknown, marital, children, work).joinToString("|")
    val before = rememberSaveable { written }
    val edited = before != written
    val leave = { if (edited) leaving = true else onCancel() }
    BackHandler(edited) { leaving = true }

    fun submit() {
        tried = true
        if (first >= 0) {
            scope.launch {
                list.animateScrollToItem(first)
                when (first) { 0 -> nameFocus.requestFocus(); 2 -> birthFocus.requestFocus(); else -> focus.clearFocus() }
            }
            return
        }
        if (solar == null || range.isNotEmpty() && hours == null) return // 음력 날짜나 시를 바꾸는 중이다. 곧 끝난다.
        val adult = age!! >= 19
        val draft = (original ?: Person(id = id, name = "", gender = "", year = 0, month = 0, day = 0)).copy(
            name = name.trim(), gender = gender!!, lunar = lunar, leap = useLeap,
            year = digits.take(4).toInt(), month = digits.substring(4, 6).toInt(), day = digits.drop(6).toInt(),
            hour = if (timeUnknown) null else time!! / 60, minute = if (timeUnknown) null else time!! % 60,
            place = if (placeUnknown) null else place, longitude = if (placeUnknown) null else longitude,
            marital = marital.takeIf { adult }, children = children.takeIf { adult }, work = work.takeIf { adult },
        )
        // 이름만 고쳤으면 답을 지키고, 사주가 달라졌으면 질문도 달라지므로 비운다.
        val same = original != null && original.copy(name = "") == draft.copy(name = "")
        onSave(if (same) draft else draft.copy(answers = emptyMap(), read = 0, alias = "", line = "", engine = ""))
    }

    OneScreen(
        title = if (original == null) "누구의 사주를 볼까요?" else "${original.name}님 정보 수정",
        onBack = leave, listState = list,
        bottom = { PillBar("취소", leave, if (original == null) "사주 보기" else "저장", onRight = ::submit) },
    ) {
        item {
            Field("성명", nameError.takeIf { tried }, first == 0) {
                TextInput(name, { name = firstLetters(it, 20) }, "예: 홍길동", Modifier.focusRequester(nameFocus),
                    KeyboardOptions(capitalization = KeyboardCapitalization.None, imeAction = ImeAction.Done), label = "성명", wrong = tried && nameError != null)
            }
        }
        item { Field("성별", genderError.takeIf { tried }, first == 1) { Choice(listOf("여" to "여성", "남" to "남성"), gender) { gender = it }
            Text("10년 흐름의 차례를 정할 때 써요.", Modifier.padding(top = 8.dp), style = Type.small, color = palette.sub)
        } }
        item {
            Field("생년월일", birthShown, first == 2) {
                Choice(listOf("양력" to "양력", "음력" to "음력"), if (lunar) "음력" else "양력") { lunar = it == "음력" }
                TextInput(
                    digits, { new -> digits = new.filter(Char::isDigit).take(8); if (digits.length == 8) focus.clearFocus() }, "예: 1990. 05. 05", Modifier.padding(top = 8.dp).focusRequester(birthFocus).onFocusChanged { if (it.isFocused) wasInBirth = true else if (wasInBirth) birthLeft = true },
                    KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done), transform = ::dateMask, label = "생년월일 여덟 자리", wrong = birthShown != null,
                )
                if (digits.length < 8 && birthShown == null) Text("태어난 해 네 자리부터, 숫자 여덟 자리", Modifier.padding(top = 8.dp), style = Type.small, color = palette.sub)
                if (lunar && check.leapPossible) {
                    Text("${year}년에는 ${digits.substring(4, 6).toInt()}월이 두 번 있어요. 어느 쪽인가요?", Modifier.padding(top = 12.dp, bottom = 8.dp), style = Type.small, color = palette.sub)
                    Choice(listOf("평" to "평달", "윤" to "윤달"), if (leap) "윤" else "평") { leap = it == "윤" }
                }
                if (solar != null && !future) Text(
                    if (lunar) "양력 ${solar.year}년 ${solar.monthValue}월 ${solar.dayOfMonth}일이에요. 맞나요?" else "만 ${age}세",
                    Modifier.padding(top = 8.dp), style = Type.small, color = palette.sub,
                )
            }
        }
        item {
            Field("태어난 시각", timeError.takeIf { tried }, first == 3) {
                PickerRow(if (timeUnknown) "모름" else time?.let { clockText(it / 60, it % 60).let { t -> if (range.isEmpty()) t else "$range ($t)" } }, "태어난 시각 고르기", !timeUnknown) { focus.clearFocus(); pickingTime = true }
                CheckRow("시각을 몰라요", timeUnknown) { timeUnknown = it }
                if (timeUnknown) Text("몰라도 괜찮아요. 태어난 시 두 글자는 비워 두고, 시각에 따라 달라지는 글에는 표시를 붙여 드릴게요.", style = Type.small, color = palette.sub)
            }
        }
        item {
            Field("태어난 곳", placeError.takeIf { tried }, first == 4) {
                PickerRow(if (placeUnknown) "모름 · 목록에 없음" else place, "태어난 곳 고르기", true) { focus.clearFocus(); pickingPlace = true }
                Text(
                    if (placeUnknown) "서울을 기준으로 계산할게요. 우리나라 밖에서 태어났다면 결과가 맞지 않을 수 있어요." else "같은 시각이라도 지역마다 해의 위치가 조금 달라서 여쭤봐요.",
                    Modifier.padding(top = 4.dp), style = Type.small, color = palette.sub,
                )
            }
        }
        if (age == null || age >= 19) item {
            Field("지금 상황 (선택)", null, false) {
                Text(if (age != null && age >= 65) "안 적어도 풀이는 나와요. 하는 일을 적으면 일 이야기가 상황에 맞게 바뀌어요." else "안 적어도 풀이는 나와요. 적으면 상황에 안 맞는 문장이 줄어요.", style = Type.small, color = palette.sub)
                // 예전에는 이혼과 사별이 한 칸이었다. 그렇게 저장한 사람에게는 다시 고를 때까지 그 칸을 남긴다.
                Chips("결혼", listOf("미혼", "기혼", "이혼", "사별") + listOfNotNull("이혼·사별".takeIf { original?.marital == it }), marital) { marital = it }
                Chips("자녀", listOf("있음", "없음"), children) { children = it }
                Chips("하는 일", listOf("직장인", "자영업·사업", "프리랜서", "학생", "구직 중", "전업주부", "은퇴·쉬는 중"), work) { work = it }
            }
        }
    }

    if (leaving) ConfirmDialog("저장하지 않고 나갈까요?", "지금 적은 내용은 사라져요.", "나가기", { leaving = false }, cancel = "계속 쓰기") { leaving = false; onCancel() }
    if (pickingTime) TimeSheet(time, hours.orEmpty(), { pickingTime = false }) { h, m, name -> hour = h; minute = m; range = name; timeUnknown = false; pickingTime = false }
    if (pickingPlace) PlaceSheet(places, { pickingPlace = false }) { p ->
        place = p?.full; longitude = p?.longitude; placeUnknown = p == null; pickingPlace = false
    }
}

@Composable
private fun Field(label: String, error: String?, announce: Boolean, content: @Composable () -> Unit) {
    CardBox(Modifier.semantics { if (error != null) error(error) }) {
        Text(label, Modifier.padding(bottom = 8.dp).semantics { heading() }, style = Type.label, color = if (error == null) palette.sub else palette.error)
        content()
        if (error != null) Text(error, Modifier.padding(top = 8.dp).semantics { if (announce) liveRegion = LiveRegionMode.Assertive }, style = Type.small, color = palette.error)
    }
}

/** 앞에서부터 글자 n개. 그림 문자를 반으로 자르지 않는다. */
fun firstLetters(text: String, n: Int): String {
    val end = BreakIterator.getCharacterInstance().apply { setText(text) }.next(n)
    return if (end == BreakIterator.DONE) text else text.substring(0, end)
}

/** 19900505 → 1990. 05. 05 */
private fun dateMask(text: AnnotatedString): TransformedText {
    val t = text.text
    val shown = buildString { t.forEachIndexed { i, c -> if (i == 4 || i == 6) append(". "); append(c) } }
    val map = object : OffsetMapping {
        override fun originalToTransformed(offset: Int) = offset + (if (offset > 4) 2 else 0) + (if (offset > 6) 2 else 0)
        override fun transformedToOriginal(offset: Int) = (0..t.length).last { originalToTransformed(it) <= offset }
    }
    return TransformedText(AnnotatedString(shown), map)
}

@Composable
private fun TextInput(value: String, onChange: (String) -> Unit, hint: String, modifier: Modifier, keyboard: KeyboardOptions, label: String, wrong: Boolean, transform: (AnnotatedString) -> TransformedText = { TransformedText(it, OffsetMapping.Identity) }) {
    val focus = LocalFocusManager.current
    BasicTextField(
        value, onChange, modifier.fillMaxWidth().semantics { contentDescription = label }, singleLine = true, textStyle = Type.opening.copy(color = palette.title), cursorBrush = SolidColor(palette.accent),
        keyboardOptions = keyboard, keyboardActions = KeyboardActions { focus.clearFocus() }, visualTransformation = transform,
        decorationBox = { inner ->
            Column {
                Box(Modifier.fillMaxWidth().heightIn(min = 48.dp), Alignment.CenterStart) {
                    if (value.isEmpty()) Text(hint, style = Type.opening, color = palette.sub)
                    inner()
                }
                Box(Modifier.fillMaxWidth().heightIn(min = if (wrong) 2.dp else 1.dp).background(if (wrong) palette.error else palette.edge))
            }
        },
    )
}

@Composable
private fun Choice(options: List<Pair<String, String>>, selected: String?, onSelect: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().clip(CircleShape).background(palette.track).padding(4.dp).selectableGroup(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        options.forEach { (key, label) ->
            val on = key == selected
            Box(
                Modifier.weight(1f).clip(CircleShape).background(if (on) palette.accent else Color.Transparent).selectable(on, role = Role.RadioButton) { onSelect(key) }.heightIn(min = 48.dp).padding(8.dp),
                Alignment.Center,
            ) { Text(label, style = Type.strong, color = if (on) palette.onAccent else palette.body) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Chips(label: String, options: List<String>, selected: String?, onSelect: (String?) -> Unit) {
    Text(label, Modifier.padding(top = 16.dp, bottom = 4.dp), style = Type.label, color = palette.title)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        options.forEach { o ->
            val on = o == selected
            // 한 번 더 누르면 풀린다.
            Box(Modifier.clip(CircleShape).heightIn(min = 48.dp).toggleable(on, role = Role.Checkbox) { onSelect(if (on) null else o) }, Alignment.Center) {
                Text(
                    o, Modifier.clip(CircleShape).background(if (on) palette.accentSoft else Color.Transparent).border(1.dp, if (on) palette.accent else palette.edge, CircleShape).padding(horizontal = 16.dp, vertical = 8.dp),
                    style = Type.item, color = if (on) palette.accent else palette.body,
                )
            }
        }
    }
}

@Composable
private fun PickerRow(value: String?, label: String, enabled: Boolean, onClick: () -> Unit) {
    Column {
        Row(Modifier.fillMaxWidth().clickable(enabled = enabled, onClickLabel = label, role = Role.Button, onClick = onClick).heightIn(min = 52.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(value ?: "선택 안 함", Modifier.weight(1f), style = Type.opening, color = if (value == null || !enabled) palette.sub else palette.title)
            if (enabled) Icon(painterResource(R.drawable.ic_down), null, Modifier.size(20.dp), tint = palette.sub)
        }
        Box(Modifier.fillMaxWidth().heightIn(min = 1.dp).background(palette.edge))
    }
}

@Composable
private fun CheckRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.toggleable(checked, role = Role.Checkbox, onValueChange = onChange).heightIn(min = 48.dp).padding(end = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(24.dp).clip(CircleShape).background(if (checked) palette.accent else Color.Transparent).border(1.5.dp, if (checked) palette.accent else palette.sub, CircleShape), Alignment.Center) {
            if (checked) Icon(painterResource(R.drawable.ic_check), null, Modifier.size(16.dp), tint = palette.onAccent)
        }
        Text(label, style = Type.item, color = palette.body)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Sheet(onDismiss: () -> Unit, handle: Boolean = true, content: @Composable () -> Unit) {
    ModalBottomSheet(
        onDismiss, sheetState = rememberBottomSheetState(SheetValue.Hidden, setOf(SheetValue.Hidden, SheetValue.Expanded)),
        shape = RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp), containerColor = palette.card,
        dragHandle = if (handle) { { BottomSheetDefaults.DragHandle() } } else null, content = { content() },
    )
}

@Composable
private fun TimeSheet(time: Int?, hours: List<BirthHour>, onDismiss: () -> Unit, onPick: (Int, Int, String) -> Unit) {
    var h by rememberSaveable { mutableStateOf(time?.div(60) ?: 12) }
    var m by rememberSaveable { mutableStateOf(time?.rem(60) ?: 0) }
    // 처음 보이는 12시는 고른 값이 아니다. 한 번이라도 돌리거나 적어야 고른 것으로 친다.
    var picked by rememberSaveable { mutableStateOf(time != null) }
    var picker by remember { mutableStateOf<TimePicker?>(null) }
    var byRange by rememberSaveable { mutableStateOf(false) }
    val low = lowScreen()
    Sheet(onDismiss, handle = !low) {
        // 낮은 화면에서도 버튼이 밀려나지 않게 가운데만 굴린다.
        Column(Modifier.padding(start = 24.dp, end = 24.dp, top = if (low) 12.dp else 0.dp, bottom = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("태어난 시각", Modifier.semantics { heading() }, style = Type.bar, color = palette.title)
                if (!low) Text(if (byRange) "들은 시간대를 고르면 그 가운데 시각으로 넣어요. 서머타임이 있던 날은 그날 시계에 맞춰 늦춰 적었어요." else "출생 기록에 적힌 시계 시각 그대로 골라 주세요.", Modifier.padding(top = 4.dp), style = Type.small, color = palette.sub, textAlign = TextAlign.Center)
                TextAction(if (byRange) "시계 시각으로 고르기" else "대충만 알아요 (두 시간 단위)") { byRange = !byRange }
                if (byRange) Column(Modifier.padding(vertical = 8.dp).selectableGroup()) {
                    hours.forEach { (name, from, to, at) ->
                        val on = picked && at == h * 60 + m
                        Box(
                            Modifier.fillMaxWidth().clip(CircleShape).background(if (on) palette.accentSoft else Color.Transparent)
                                .selectable(on, role = Role.RadioButton) { h = at / 60; m = at % 60; picked = true }.heightIn(min = 48.dp).padding(horizontal = 16.dp),
                            Alignment.CenterStart,
                        ) { Text("$name · ${edge(from)}~${edge(to)}", style = Type.item, color = if (on) palette.accent else palette.body) }
                    }
                } else {
                    AndroidView(
                        factory = { context ->
                            // 휴대폰 언어와 상관없이 오전·오후로 보인다.
                            val korean = context.createConfigurationContext(Configuration(context.resources.configuration).apply { setLocale(Locale.KOREA) })
                            val themed = ContextThemeWrapper(korean, R.style.Theme_Saju)
                            (LayoutInflater.from(themed).inflate(R.layout.time_picker, null) as TimePicker).apply {
                                setIs24HourView(false)
                                // 기본 숫자가 작아 키운다. 안드로이드 10부터 바꿀 수 있다. 칸도 글자만큼 넓힌다.
                                numberPickers().forEach {
                                    if (Build.VERSION.SDK_INT >= 29) it.textSize = 22 * resources.displayMetrics.scaledDensity
                                    it.layoutParams = it.layoutParams.apply { width = (64 * resources.displayMetrics.density * resources.configuration.fontScale.coerceIn(1f, 1.5f)).toInt() }
                                }
                                this.hour = h; this.minute = m
                                setOnTimeChangedListener { _, newHour, newMinute -> h = newHour; m = newMinute; picked = true }
                                // 자판으로 적는 동안에는 위의 알림이 오지 않는다.
                                numberPickers().forEach { n -> n.children.filterIsInstance<EditText>().forEach { it.doAfterTextChanged { picked = true } } }
                                picker = this
                            }
                        },
                        modifier = Modifier.padding(vertical = 8.dp),
                    )
                    // 12시는 낮과 밤을 헷갈리기 쉽다.
                    if (!picked) TextAction("낮 12시가 맞아요") { onPick(12, 0, "") }
                    else Text(if (h == 0) "밤 12시, 자정이 막 지난 시각이에요" else if (h == 12) "낮 12시, 점심 무렵이에요" else "", style = Type.small, color = palette.accent)
                }
            }
            // 아직 고르지 않았는데 정오로 들어가는 일이 없게 한다.
            val chosen = hours.find { it.at == h * 60 + m }
            PillBar("취소", onDismiss, "이 시각으로", enabled = picked && (!byRange || chosen != null)) {
                // 숫자를 자판으로 넣은 뒤 바로 누르면 아직 반영되지 않았다. 칸에서 빠져나와야 값이 들어온다.
                val p = picker.takeIf { !byRange }
                p?.clearFocus()
                onPick(p?.hour ?: h, p?.minute ?: m, if (byRange) chosen!!.name else "")
            }
        }
    }
}

private fun edge(minute: Int) = if (minute % 1440 == 0) "밤 12:00" else clockText(minute / 60, minute % 60)

/** 가로로 눕힌 휴대폰처럼 낮은 화면. */
@Composable
private fun lowScreen() = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.height.toDp() } < 480.dp

private fun ViewGroup.numberPickers(): List<NumberPicker> =
    children.flatMap { if (it is NumberPicker) sequenceOf(it) else (it as? ViewGroup)?.numberPickers().orEmpty().asSequence() }.toList()

@Composable
private fun PlaceSheet(places: List<Place>, onDismiss: () -> Unit, onPick: (Place?) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    val found = remember(query) { places.search(query).groupBy { it.region } }
    val focus = remember { FocusRequester() }
    val low = lowScreen()
    Sheet(onDismiss, handle = !low) {
        Column(Modifier.fillMaxHeight(if (low) 1f else 0.92f)) {
            if (!low) Text("태어난 곳", Modifier.padding(horizontal = 24.dp).semantics { heading() }, style = Type.bar, color = palette.title)
            Row(
                Modifier.padding(horizontal = 24.dp, vertical = 12.dp).fillMaxWidth().clip(CircleShape).background(palette.background).heightIn(min = 52.dp).padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(painterResource(R.drawable.ic_search), null, Modifier.size(22.dp), tint = palette.sub)
                BasicTextField(
                    query, { query = it }, Modifier.weight(1f).focusRequester(focus).semantics { contentDescription = "시·군·구 찾기" }, singleLine = true,
                    textStyle = Type.item.copy(color = palette.title), cursorBrush = SolidColor(palette.accent),
                    decorationBox = { inner -> Box(contentAlignment = Alignment.CenterStart) { if (query.isEmpty()) Text("시·군·구 이름, 옛 이름도 돼요", style = Type.item, color = palette.sub); inner() } },
                )
                if (query.isNotEmpty()) IconAction(R.drawable.ic_close, "지우기") { query = "" }
            }
            LazyColumn(Modifier.weight(1f)) {
                item { PlaceRow("모름 · 목록에 없음", "서울을 기준으로 계산해요") { onPick(null) } }
                if (found.isEmpty()) item { Text("'$query'에 맞는 곳을 찾지 못했어요. 지금의 시·군·구 이름이나 '부산', '경남' 같은 시·도 이름으로 찾아보세요.", Modifier.padding(24.dp), style = Type.body, color = palette.sub) }
                found.forEach { (region, list) ->
                    item { Text(region, Modifier.padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 4.dp).semantics { heading() }, style = Type.label, color = palette.sub) }
                    list.forEach { p -> item { PlaceRow(p.full, if (p.name.isEmpty()) "시·군·구는 몰라요" else p.matchedAlias(query)?.let { "'$it'도 여기예요" }) { onPick(p) } } }
                }
            }
        }
    }
    // 낮은 화면(가로)에서는 키보드가 목록을 다 가려서, 찾기 칸을 눌러야 연다.
    LaunchedEffect(Unit) { if (!low) focus.requestFocus() }
}

@Composable
private fun PlaceRow(name: String, note: String?, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 52.dp).padding(horizontal = 24.dp, vertical = 10.dp), verticalArrangement = Arrangement.Center) {
        Text(name, style = Type.item, color = palette.title)
        if (note != null) Text(note, style = Type.small, color = palette.sub)
    }
}
