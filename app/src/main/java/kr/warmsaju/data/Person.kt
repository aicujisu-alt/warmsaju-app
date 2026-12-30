package kr.warmsaju.data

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
    val line: String = "",
    val engine: String = "",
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

/** 정오는 '오후 12:00'이라고 하면 밤으로 읽는 사람이 있다. */
fun clockText(hour: Int, minute: Int) = if (hour == 12 && minute == 0) "낮 12:00" else
    "${if (hour < 12) "오전" else "오후"} ${if (hour % 12 == 0) 12 else hour % 12}:${minute.toString().padStart(2, '0')}"
