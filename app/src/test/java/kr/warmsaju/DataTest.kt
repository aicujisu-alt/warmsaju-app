package kr.warmsaju

import java.io.File
import kr.warmsaju.data.PeopleStore
import kr.warmsaju.data.Person
import kr.warmsaju.data.clockText
import kr.warmsaju.data.parsePlaces
import kr.warmsaju.data.search
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DataTest {
    @get:Rule val dir = TemporaryFolder()
    private val person = Person(id = "a", name = "홍길동", gender = "남", year = 1990, month = 5, day = 5, hour = 0, minute = 5)

    @Test fun `저장한 사람을 그대로 읽는다`() {
        val store = PeopleStore(File(dir.root, "people.json"))
        assertEquals(PeopleStore.Loaded(emptyList(), false), store.load())
        val people = listOf(person.copy(answers = mapOf("2012년(25세) 질문" to true)), person.copy(id = "b", name = "이\"솔", hour = null, minute = null))
        store.save(people)
        assertEquals(PeopleStore.Loaded(people, false), store.load())
    }

    @Test fun `깨진 파일은 지우지 않고 남긴다`() {
        val file = File(dir.root, "people.json").apply { writeText("{\"version\":1,\"people\":[{") }
        assertTrue(PeopleStore(file).load().broken)
        assertFalse(file.exists())
        assertEquals("{\"version\":1,\"people\":[{", dir.root.listFiles()!!.single().readText())
    }

    @Test fun `시각을 모르면 시와 분을 모두 뺀다`() {
        val input = person.copy(hour = null, minute = null).engineInput()
        assertNull(input["hour"]); assertNull(input["minute"]); assertNull(input["longitude"])
        assertNull(person.engineInput(hideName = true)["name"])
        assertEquals("오전 12:05", clockText(0, 5))
        assertEquals("오후 12:00", clockText(12, 0))
        assertEquals("오후 11:59", clockText(23, 59))
    }

    @Test fun `태어난 곳을 새 이름과 옛 이름으로 찾는다`() {
        val places = parsePlaces(File("src/main/assets/places.tsv").readText())
        assertEquals(241, places.size)
        assertTrue(places.all { it.longitude in 124.0..131.0 && it.name.isNotBlank() })
        assertEquals(places.size, places.map { it.full }.toSet().size)
        assertEquals("창원시", places.search("마산").single().name)
        assertEquals("마산", places.search("마산").single().matchedAlias("마산"))
        assertEquals(listOf("부산광역시 중구"), places.search("부산 중구").map { it.full })
        assertTrue(places.search("고성").map { it.region }.containsAll(listOf("강원특별자치도", "경상남도")))
        assertEquals("이북 지역 평양시", places.search("평양").single().full)
        assertTrue(places.search("뉴욕").isEmpty())
    }
}
