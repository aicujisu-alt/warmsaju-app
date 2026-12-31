package kr.warmsaju

import java.io.File
import java.time.LocalDate
import kr.warmsaju.data.Kept
import kr.warmsaju.data.PeopleStore
import kr.warmsaju.data.Person
import kr.warmsaju.data.YearView
import kr.warmsaju.data.editedFrom
import kr.warmsaju.data.keep
import kr.warmsaju.data.monthLine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class YearTest {
    @get:Rule val dir = TemporaryFolder()
    private val person = Person(id = "a", name = "홍길동", gender = "남", year = 1990, month = 5, day = 5, hour = 9, minute = 30, work = "직장인")
    private val year = YearView(
        year = 2027, started = false, note = "", todo = "계약서는 한 번 더 읽으세요.", verdict = "조심",
        story = listOf("2027년에는 배울 일이 늘어요.", "2027년은 조심할 해예요. 고집이 세지기 쉬워요."), care = "", lead = "꼭 정해야 한다면", `when` = "4월 5일~5월 5일", cal = null, months = emptyList(), honest = "",
    )
    private fun day(s: String) = LocalDate.parse(s)

    @Test fun `1점 5 버전에서 저장한 목록을 그대로 읽는다`() {
        val file = File(dir.root, "people.json").apply {
            writeText("""{"version":1,"people":[{"id":"a","name":"홍길동","gender":"남","lunar":false,"leap":false,"year":1990,"month":5,"day":5,"hour":9,"minute":30,"place":null,"longitude":null,"marital":null,"children":null,"work":"직장인","answers":{"2012년(만 22세) 질문":true},"read":2,"seen":[0,2],"alias":"이슬과 빗물","line":"조용한 사람","engine":"옛것"}]}""")
        }
        val loaded = PeopleStore(file).load()
        assertEquals(emptyList<File>(), loaded.broken)
        assertEquals(listOf(person.copy(answers = mapOf("2012년(만 22세) 질문" to true), read = 2, seen = setOf(0, 2), alias = "이슬과 빗물", engine = "옛것")), loaded.people)
    }

    @Test fun `보던 화면을 글자열로 저장했다가 그대로 되살린다`() {
        for (s in listOf(Screen.Home, Screen.About, Screen.Input("x"), Screen.Summary("x"), Screen.Year("x"), Screen.Reading("x", 3), Screen.Reading("x", 1, 1))) assertEquals(s, Screen.restore(s.save()))
        assertEquals("1.5가 저장한 자리", Screen.Reading("x", 3), Screen.restore("reading/x/3"))
    }

    @Test fun `이달 한 줄은 그달의 마지막 날까지만 보인다`() {
        val p = person.copy(monthSay = "내 속도대로 가면 돼요", monthUntil = "2027-01-04")
        assertEquals("내 속도대로 가면 돼요", p.monthLine(day("2027-01-04")))
        assertEquals("", p.monthLine(day("2027-01-05")))
        assertEquals("", person.monthLine(day("2027-01-05")))
    }

    @Test fun `본 글을 해마다 하나씩 남기고 글이 그대로면 처음 본 날을 지킨다`() {
        val first = person.keep(year, day("2026-12-31"))
        assertEquals(listOf(Kept(2027, "2026-12-31", "조심", "2027년은 조심할 해예요. 고집이 세지기 쉬워요.", "계약서는 한 번 더 읽으세요.", "4월 5일~5월 5일")), first.kept)
        // 새해가 시작되면 '올해는'으로 부르고 좋은 때도 남은 것만 적는다. 뜻이 같으니 처음 글을 둔다.
        assertSame(first, first.keep(year.copy(started = true, story = listOf("올해는 조심할 해예요. 고집이 세지기 쉬워요."), `when` = ""), day("2027-05-20")))
        // 풀이가 바뀌면 바뀐 글과 그날을 남긴다. '올해'는 나중에 읽으면 다른 해가 되니 연도로 적는다.
        val changed = first.keep(year.copy(verdict = "살핌", story = listOf("올해는 한 번 더 살펴볼 해예요.")), day("2027-05-20")).kept.single()
        assertEquals(listOf("2027-05-20", "살핌", "2027년은 한 번 더 살펴볼 해예요."), listOf(changed.seen, changed.verdict, changed.line))
        assertEquals(listOf(2027, 2028), first.keep(year.copy(year = 2028), day("2027-11-20")).kept.map { it.year })
        assertSame("시각을 몰라 비운 해", person, person.keep(year.copy(verdict = ""), day("2026-12-31")))
    }

    @Test fun `고친 사람에게 앞 정보로 만든 글을 남기지 않는다`() {
        val old = person.copy(answers = mapOf("질문" to true), read = 3, alias = "큰 산", engine = "1", monthSay = "글", monthUntil = "2027-01-04").keep(year, day("2026-12-31"))
        assertEquals("이름만 고치면 모두 지킨다", old.copy(name = "홍길순"), old.copy(name = "홍길순").editedFrom(old))
        val job = old.copy(work = "구직 중").editedFrom(old)
        assertEquals("처지를 고치면 카드와 답은 비우고 남긴 글은 지킨다", person.copy(work = "구직 중", kept = old.kept), job)
        assertEquals("태어난 날을 고치면 남긴 글도 비운다", person.copy(day = 6), old.copy(day = 6).editedFrom(old))
        assertEquals(person, person.editedFrom(null))
    }
}
