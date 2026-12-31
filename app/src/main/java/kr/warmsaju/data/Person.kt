package kr.warmsaju.data

import java.time.LocalDate
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

@Serializable
data class Person(
    val id: String,
    val name: String,
    val gender: String, // "남" 또는 "여"
    val lunar: Boolean = false,
    val leap: Boolean = false,
    val year: Int,
    val month: Int,
    val day: Int,
    val hour: Int? = null, // 모르면 시와 분이 모두 없다.
    val minute: Int? = null,
    val place: String? = null, // 모르면 없다. 엔진이 서울로 계산하고 '확인할 점'에 적는다.
    val longitude: Double? = null,
    val marital: String? = null,
    val children: String? = null,
    val work: String? = null,
    val answers: Map<String, Boolean> = emptyMap(),
    val read: Int = 0, // 마지막으로 읽던 부. '이어서 읽기'에 쓴다.
    val seen: Set<Int> = emptySet(), // 한 번이라도 연 부. 목록에 표시한다.
    // 홈 카드에 쓰는 글. 엔진이 바뀌면 다시 만든다.
    val alias: String = "",
    val engine: String = "",
    val monthSay: String = "", // 이달 한 줄. 태어난 시각을 몰라 말할 수 없으면 빈칸이다.
    val monthUntil: String = "", // 그 글이 맞는 마지막 날(YYYY-MM-DD). 지나면 다시 만든다.
    val kept: List<Kept> = emptyList(),
) {
    val birthText get() = "${if (lunar) "음력 " else ""}${year}년 ${if (leap) "윤" else ""}${month}월 ${day}일"
    val timeText get() = hour?.let { clockText(it, minute ?: 0) } ?: "태어난 시각 모름"

    /** 엔진에 넘기는 값. 이름을 가리면 엔진이 '당신'으로 부른다. */
    fun engineInput(hideName: Boolean = false): JsonObject = buildJsonObject {
        if (!hideName) put("name", name)
        put("gender", gender)
        put("calendar", if (lunar) "lunar" else "solar")
        put("leap", leap)
        put("year", year)
        put("month", month)
        put("day", day)
        hour?.let { put("hour", it); put("minute", minute ?: 0) }
        longitude?.let { put("longitude", it) }
        if (marital != null || children != null || work != null) putJsonObject("situation") {
            marital?.let { put("marital", it) }
            children?.let { put("children", it) }
            work?.let { put("work", it) }
        }
    }
}

/** 본 글 몇 줄. 해가 지난 뒤 그때 앱이 뭐라고 했는지 볼 수 있게 남긴다. */
@Serializable
data class Kept(val year: Int, val seen: String, val verdict: String, val line: String, val todo: String, val `when`: String)

fun Person.monthLine(today: LocalDate) = if (monthUntil >= today.toString()) monthSay else ""

/** 해마다 하나씩 남긴다. 판정과 할 일이 그대로면 처음 본 날의 글을 지킨다. 태어난 시각을 몰라 비운 해는 남기지 않는다. */
fun Person.keep(y: YearView, today: LocalDate): Person {
    val old = kept.find { it.year == y.year }
    if (y.verdict.isEmpty() || old != null && old.verdict == y.verdict && old.todo == y.todo) return this
    // '올해는'은 나중에 읽으면 다른 해가 된다.
    val line = y.story.map { it.replaceFirst(Regex("^올해는"), "${y.year}년은") }.find { it.startsWith("${y.year}년은") }.orEmpty()
    return copy(kept = kept - setOfNotNull(old) + Kept(y.year, today.toString(), y.verdict, line, y.todo, y.`when`))
}

/** 이름만 고쳤으면 모두 지킨다. 사주나 처지가 달라졌으면 질문과 카드 글도 달라지므로 비우고, 남긴 글은 태어난 정보가 그대로일 때만 지킨다. */
fun Person.editedFrom(old: Person?): Person {
    if (old == null || old.copy(name = "") == copy(name = "")) return this
    fun Person.birth() = copy(name = "", marital = null, children = null, work = null)
    return copy(answers = emptyMap(), read = 0, alias = "", engine = "", monthSay = "", monthUntil = "", kept = if (old.birth() == birth()) kept else emptyList())
}

/** 정오는 '오후 12:00'이라고 하면 밤으로 읽는 사람이 있다. */
fun clockText(hour: Int, minute: Int) = if (hour == 12 && minute == 0) "낮 12:00" else
    "${if (hour < 12) "오전" else "오후"} ${if (hour % 12 == 0) 12 else hour % 12}:${minute.toString().padStart(2, '0')}"
