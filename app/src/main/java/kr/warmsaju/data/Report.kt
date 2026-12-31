package kr.warmsaju.data

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonClassDiscriminator

// 엔진 어댑터(engine/src/view.ts)가 만드는 화면용 데이터. 두 쪽의 이름과 꼴이 같아야 한다.

@Serializable
data class Span(val t: String, val b: Boolean = false)

fun List<Span>.plain() = joinToString("") { it.t }

@Serializable
data class Pair2(val k: String, val v: String, val varies: Boolean = false)

@Serializable
data class Decade(
    val head: String, val ganzhi: String, val now: Boolean, val verdict: String, val basis: String,
    val s: List<Span>, val varies: Boolean = false,
)

@Serializable
data class YearRow(
    val year: String, val topic: String, val todo: String, val `when`: String,
    val watch: String, val basis: String, val verdict: String, val varies: Boolean = false,
)

/** 조심하거나 살필 해에는 결정을 권하지 않고, 꼭 정해야 할 때만 쓰라고 한다. */
fun YearRow.timeLabel(minor: Boolean) = if (verdict == "조심" || verdict == "살핌") (if (minor) "새로 시작한다면" else "꼭 정해야 한다면") else if (minor) "새로 시작하기 좋은 때" else "결정하기 좋은 때"

@Serializable
data class MonthRow(
    val range: String, val say: String, val ganzhi: String, val tenGod: String = "", val stage: String = "", val verdict: String,
    val now: Boolean, val varies: Boolean = false, val past: Boolean = false,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
@JsonClassDiscriminator("k")
sealed interface Block {
    @Serializable @SerialName("p")
    data class Paragraph(val h: String, val s: List<Span>, val varies: Boolean = false) : Block

    @Serializable @SerialName("cards")
    data class Cards(val title: String, val items: List<Pair2>) : Block

    @Serializable @SerialName("decades")
    data class Decades(val items: List<Decade>) : Block

    @Serializable @SerialName("years")
    data class Years(val title: String, val note: String, val items: List<YearRow>) : Block

    @Serializable @SerialName("months")
    data class Months(val title: String, val items: List<MonthRow>) : Block
}

@Serializable
data class Section(val name: String, val title: String, val blocks: List<Block>, val varies: Boolean = false)

@Serializable
data class Part(
    val title: String, val bridge: String, val preview: String, val previewVaries: Boolean, val aha: List<Span>, val ahaVaries: Boolean, val sections: List<Section>,
)

@Serializable
data class Pillar(
    val key: String, val label: String,
    val stem: String, val stemKo: String, val stemElement: String, val stemTenGod: String,
    val branch: String, val branchKo: String, val branchElement: String, val branchTenGod: String,
    val hidden: String, val stage: String, val empty: String, val unknown: Boolean,
)

@Serializable
data class ElementCount(val name: String, val count: Int)

@Serializable
data class CheckOption(val label: String, val ganzhi: String)

@Serializable
data class Check(val title: String, val text: String, val options: List<CheckOption>, val edit: Boolean = false)

@Serializable
data class PastQuestion(val year: String, val q: String, val why: String, val basis: String, val varies: Boolean = false) {
    // 해가 바뀌면 질문 목록이 달라지므로 답은 차례가 아니라 '연도+질문'으로 찾는다.
    val key get() = "$year $q"
}

/** 달력에 담을 때. 날짜는 YYYY-MM-DD이고 end도 들어간다. */
@Serializable
data class GoodTime(val title: String, val start: String, val end: String)

/** 그해 화면. 해가 바뀔 무렵이면 다가오는 해, 아니면 올해다. 태어난 시각을 몰라 말할 수 없으면 verdict가 비어 있다. */
@Serializable
data class YearView(
    val year: Int, val started: Boolean, val note: String, val todo: String, val verdict: String, val varies: Boolean = false, val story: List<String>, val care: String,
    val lead: String, val `when`: String, val cal: GoodTime?, val months: List<MonthRow>, val honest: String,
)

/** 이달 한 줄과 그 글이 맞는 마지막 날. */
@Serializable
data class MonthLine(val say: String, val until: String)

/** 요약 맨 위의 주제 단추. 몇째 부의 몇째 장으로 갈지 엔진이 정한다. */
@Serializable
data class Topic(val k: String, val part: Int, val section: Int)

const val CAUTION = "나쁜 일이 정해졌다는 뜻이 아니라, 한 번 더 살펴보라는 신호예요."

@Serializable
data class Report(
    val alias: String, val line: String, val lineVaries: Boolean,
    val age: Int, val minor: Boolean, val notice: String, val asOf: String,
    val pillars: List<Pillar>, val meNote: List<Span>, val elements: List<ElementCount>, val terms: List<Pair2>,
    val me: String, val need: String, val needWhy: String, val habit: String, val needVaries: Boolean,
    val now: List<String>, val next: String, val cal: GoodTime?, val nowVaries: Boolean,
    val checks: List<Check>, val basis: List<Pair2>, val past: List<PastQuestion>,
    val parts: List<Part>, val closing: String, val wit: String,
    val topics: List<Topic>, val year: YearView, val month: MonthLine,
) {
    val nowNote get() = if (now.any { it.contains("조심할") || it.contains("살필") }) CAUTION else ""

    /** 요약에서 태어난 시각에 따라 달라지는 곳. 표시가 셋 이상이면 하나하나 붙이지 않고 한 줄로 모은다. */
    val variesSpots: List<String> get() {
        val marks = listOf("별명 아래 한 줄" to lineVaries, "첫 이야기" to parts[0].ahaVaries, "지금 흐름" to nowVaries, "꼭 필요한 기운" to needVaries) +
            past.map { "지나온 해" to it.varies } + parts.map { "차례의 한 줄 소개" to it.previewVaries }
        return marks.filter { it.second }.map { it.first }.let { if (it.size < 3) emptyList() else it.distinct() }
    }

    // 마지막 '풀이 근거'는 부록이라 차례에서 세지 않는다.
    val chapters get() = parts.size - 1
    fun partNumber(i: Int) = if (i < chapters) "${i + 1}/$chapters" else "부록"
    fun partTitle(i: Int) = if (i < chapters) parts[i].title else "부록 · ${parts[i].title}"
}

private val elementNames = mapOf("목" to "나무", "화" to "불", "토" to "흙", "금" to "쇠", "수" to "물")
fun elementPlain(name: String) = elementNames.getValue(name)
