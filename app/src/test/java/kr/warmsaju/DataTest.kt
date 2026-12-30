package kr.warmsaju

import java.io.File
import java.io.IOException
import kr.warmsaju.data.PeopleStore
import kr.warmsaju.data.Person
import kr.warmsaju.data.clockText
import kr.warmsaju.data.parsePlaces
import kr.warmsaju.data.search
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DataTest {
    @get:Rule val dir = TemporaryFolder()
    private val person = Person(id = "a", name = "홍길동", gender = "남", year = 1990, month = 5, day = 5, hour = 0, minute = 5)

    @Test fun `저장한 사람을 그대로 읽는다`() {
        val store = PeopleStore(File(dir.root, "people.json"))
        assertEquals(PeopleStore.Loaded(emptyList(), emptyList()), store.load())
        val people = listOf(person.copy(answers = mapOf("2012년(25세) 질문" to true)), person.copy(id = "b", name = "이\"솔", hour = null, minute = null))
        store.save(people)
        assertEquals(PeopleStore.Loaded(people, emptyList()), store.load())
    }

    @Test fun `깨진 파일은 지우지 않고 남긴다`() {
        val file = File(dir.root, "people.json").apply { writeText("{\"version\":1,\"people\":[{") }
        assertEquals(1, PeopleStore(file).load().broken.size)
        assertFalse(file.exists())
        assertEquals("{\"version\":1,\"people\":[{", dir.root.listFiles()!!.single().readText())
        // 새 목록을 저장한 뒤에도, 지울 때까지 남은 파일을 알린다.
        PeopleStore(file).save(listOf(person))
        val again = PeopleStore(file).load()
        assertEquals(listOf(person), again.people); assertEquals(1, again.broken.size)
    }

    @Test fun `읽을 수도 옮길 수도 없는 파일은 빈 목록으로 덮지 않는다`() {
        val folder = dir.newFolder("locked")
        val file = File(folder, "people.json").apply { writeText("{}") }
        file.setReadable(false); folder.setWritable(false)
        val store = PeopleStore(file)
        try {
            assertEquals(emptyList<Person>(), store.load().people)
        } finally {
            folder.setWritable(true); file.setReadable(true)
        }
        assertThrows(IOException::class.java) { store.save(listOf(person)) }
        assertEquals("{}", file.readText())
    }

    @Test fun `시각을 모르면 시와 분을 모두 뺀다`() {
        val input = person.copy(hour = null, minute = null).engineInput()
        assertNull(input["hour"]); assertNull(input["minute"]); assertNull(input["longitude"])
        assertNull(person.engineInput(hideName = true)["name"])
        assertEquals("오전 12:05", clockText(0, 5))
        assertEquals("낮 12:00", clockText(12, 0))
        assertEquals("오후 12:01", clockText(12, 1))
        assertEquals("오후 11:59", clockText(23, 59))
    }

    @Test fun `태어난 곳을 새 이름과 옛 이름으로 찾는다`() {
        val places = parsePlaces(File("src/main/assets/places.tsv").readText())
        assertEquals(241, places.size)
        assertTrue(places.all { it.longitude in 124.0..131.0 && it.name.isNotBlank() })
        assertEquals(places.size, places.map { it.full }.toSet().size)
        fun full(query: String) = places.search(query).map { it.full }
        assertEquals("창원시", places.search("마산").single().name)
        assertEquals("마산", places.search("마산").single().matchedAlias("마산"))
        assertEquals(listOf("부산광역시 중구"), places.search("부산 중구").map { it.full })
        assertTrue(places.search("고성").map { it.region }.containsAll(listOf("강원특별자치도", "경상남도")))
        assertEquals("이북 지역 평양시", places.search("평양").single().full)
        assertTrue(places.search("뉴욕").isEmpty())
        // 흔히 부르는 시·도 이름. 시·도 전체가 맨 앞에 온다.
        for ((query, first) in mapOf("부산" to "부산광역시", "부산시" to "부산광역시", "서울시" to "서울특별시", "인천시" to "인천광역시", "울산시" to "울산광역시", "경남" to "경상남도", "전남" to "전라남도", "강원도" to "강원특별자치도", "전라북도" to "전북특별자치도"))
            assertEquals(query, first, full(query).first())
        for ((query, only) in mapOf("서울시 강남구" to "서울특별시 강남구", "부산해운대구" to "부산광역시 해운대구", "부산진구" to "부산진구", "경북 포항" to "경상북도 포항시", "충북 청주" to "충청북도 청주시", "분당" to "경기도 성남시", "일산" to "경기도 고양시", "세종시" to "세종시", "경기도 광주시" to "경기도 광주시"))
            assertTrue("$query ${full(query)}", only in full(query))
        assertEquals("분당", places.search("경기 분당").single().matchedAlias("경기 분당"))
        assertEquals(12, full("북한").size)
        assertEquals(129.05, places.search("부산").first().longitude, 0.05)
    }
}
