package kr.warmsaju

import android.app.Application
import android.os.SystemClock
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import java.io.File
import java.io.IOException
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kr.warmsaju.data.PeopleStore
import kr.warmsaju.data.Person
import kr.warmsaju.data.Report
import kr.warmsaju.data.keep
import kr.warmsaju.share.cleanShared

sealed interface Screen {
    data object Home : Screen
    data object About : Screen
    data class Input(val id: String) : Screen // 새 사람이면 아직 목록에 없는 번호다.
    data class Summary(val id: String) : Screen
    data class Year(val id: String) : Screen
    data class Reading(val id: String, val part: Int, val section: Int = 0) : Screen // section은 처음 펼칠 장

    // 앱이 정리됐다가 돌아와도 보던 곳을 잇도록 글자열로 저장한다.
    fun save() = when (this) {
        Home -> "home"
        About -> "about"
        is Input -> "input/$id"
        is Summary -> "summary/$id"
        is Year -> "year/$id"
        is Reading -> "reading/$id/$part" + if (section > 0) "/$section" else ""
    }

    companion object {
        fun restore(s: String): Screen {
            val p = s.split("/")
            return when (p[0]) {
                "about" -> About
                "input" -> Input(p[1])
                "summary" -> Summary(p[1])
                "year" -> Year(p[1])
                "reading" -> Reading(p[1], p[2].toInt(), p.getOrNull(3)?.toInt() ?: 0)
                else -> Home
            }
        }
    }
}

sealed interface ReportState {
    val id: String

    data class Loading(override val id: String) : ReportState
    data class Failed(override val id: String) : ReportState
    data class Ready(override val id: String, val report: Report) : ReportState
}

val KOREA: ZoneId = ZoneId.of("Asia/Seoul")

class AppViewModel @JvmOverloads constructor(
    application: Application, private val saved: SavedStateHandle, private val store: PeopleStore = (application as App).store,
) : AndroidViewModel(application) {
    private val app get() = getApplication<App>()
    val engine get() = app.engine
    val places get() = app.places

    /** null이면 아직 읽는 중이다. */
    private val _people = MutableStateFlow<List<Person>?>(null)
    val people: StateFlow<List<Person>?> = _people
    private val _saveFailed = MutableStateFlow(false)
    val saveFailed: StateFlow<Boolean> = _saveFailed
    private val _broken = MutableStateFlow<List<File>>(emptyList())
    val broken: StateFlow<List<File>> = _broken

    private val stackState = saved.getStateFlow("stack", arrayListOf("home"))
    val stack = stackState.map { it.map(Screen::restore) }
    val currentStack get() = stackState.value.map(Screen::restore)

    private val _report = MutableStateFlow<ReportState>(ReportState.Loading(""))
    val report: StateFlow<ReportState> = _report
    private var reportKey: Pair<Person, LocalDate>? = null
    private var reportJob: Job? = null
    private var cardJob: Job? = null
    private val writing = Mutex()

    init {
        viewModelScope.launch {
            val loaded = withContext(Dispatchers.IO) { store.load() }
            _broken.value = loaded.broken
            _people.value = loaded.people
            refreshCards()
        }
    }

    /** 화면이 마지막으로 바뀐 때. 두 번 누른 손가락이 새 화면의 버튼까지 누르지 않게 하는 데 쓴다. */
    var movedAt = 0L
        private set

    private fun go(stack: List<String>) { movedAt = SystemClock.uptimeMillis(); saved["stack"] = ArrayList(stack) }

    /** 같은 화면이 겹쳐 열리지 않게 한다. */
    fun open(screen: Screen) { if (currentStack.last()::class != screen::class) go(stackState.value + screen.save()) }
    fun replace(screen: Screen) = go(stackState.value.dropLast(1) + screen.save())
    fun back() { if (stackState.value.size > 1) go(stackState.value.dropLast(1)) }

    fun add() = open(Screen.Input(UUID.randomUUID().toString()))
    fun home() = go(listOf("home"))

    fun person(id: String) = _people.value?.find { it.id == id }

    /** 같은 사람을 같은 날 다시 열면 만들어 둔 풀이를 쓴다. 날짜가 바뀌면 새로 만든다. */
    fun load(id: String, retry: Boolean = false) {
        val person = person(id) ?: return
        val key = person.copy(answers = emptyMap(), read = 0, seen = emptySet(), alias = "", engine = "", monthSay = "", monthUntil = "", kept = emptyList()) to LocalDate.now(KOREA)
        if (key == reportKey && !retry) return
        // 날짜만 바뀌었으면 새 풀이가 될 때까지 보던 풀이를 둔다. 읽던 자리를 잃지 않는다.
        val keep = reportKey?.first == key.first && _report.value is ReportState.Ready
        reportKey = key
        reportJob?.cancel()
        if (!keep) _report.value = ReportState.Loading(id)
        reportJob = viewModelScope.launch {
            _report.value = try {
                val r = engine.report(person, System.currentTimeMillis())
                put(person) { it.keep(r.year, key.second) }
                ReportState.Ready(id, r)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                ReportState.Failed(id)
            }
        }
    }

    /** 가리고 보낼 때는 이름 없이 처음부터 다시 계산한다. 본문 어디에도 이름이 남지 않는다. */
    suspend fun reportForSharing(person: Person, hide: Boolean) = engine.report(person, System.currentTimeMillis(), hideName = hide)

    /** 저장하고 요약을 연다. 고친 사람이면 지나온 해에 답한 내용을 지키지 않는다(질문이 달라진다). */
    fun save(person: Person) {
        // 새로 넣은 사람은 맨 위에 둔다.
        update { list -> if (list.none { it.id == person.id }) listOf(person) + list else list.map { if (it.id == person.id) person else it } }
        refreshCards()
        val rest = stackState.value.dropLast(1).filterNot { it == Screen.Summary(person.id).save() }
        go(rest + Screen.Summary(person.id).save())
    }

    fun delete(id: String) {
        home()
        cleanShared(app, all = true) // 보내려고 만든 파일에도 이름이 있다.
        update { list -> list.filterNot { it.id == id } }
    }

    fun answer(id: String, key: String, yes: Boolean?) = update { list ->
        list.map { if (it.id != id) it else it.copy(answers = if (yes == null) it.answers - key else it.answers + (key to yes)) }
    }

    fun read(id: String, part: Int) {
        if (person(id)?.let { it.read == part && part in it.seen } == false) update { list -> list.map { if (it.id == id) it.copy(read = part, seen = it.seen + part) else it } }
    }

    fun deleteBroken() { _broken.value.forEach { it.delete() }; _broken.value = emptyList() }

    private fun update(change: (List<Person>) -> List<Person>) {
        // 목록을 읽기 전에는 화면이 뜨지 않는다. 그래도 빈 목록으로 파일을 덮는 일은 막는다.
        _people.value = change(_people.value ?: return)
        write()
    }

    /** 마지막 상태만 디스크에 남으면 된다. 자물쇠 안에서 그때의 최신 값을 쓴다. */
    fun write() {
        _saveFailed.value = false
        viewModelScope.launch(Dispatchers.IO) {
            writing.withLock { try { store.save(_people.value.orEmpty()) } catch (_: IOException) { _saveFailed.value = true } }
        }
    }

    fun ignoreSaveFailure() { _saveFailed.value = false }

    /** 계산한 글을 그 사람에게 붙인다. 계산하는 동안 고쳤으면 앞 정보로 만든 글이므로 버린다. */
    private fun put(from: Person, change: (Person) -> Person) {
        val now = person(from.id)?.takeIf { it.engineInput() == from.engineInput() } ?: return
        val next = change(now)
        if (next != now) update { list -> list.map { if (it.id == from.id) next else it } }
    }

    /** 홈 카드에 쓰는 별명과 이달 한 줄. 엔진이 바뀌었거나 달이 지난 사람만 다시 계산한다. */
    fun refreshCards() {
        cardJob?.cancel()
        cardJob = viewModelScope.launch { fillCards(LocalDate.now(KOREA).toString()) }
    }

    private suspend fun fillCards(today: String) {
        for (p in _people.value.orEmpty().filter { it.engine != engine.version || it.monthUntil < today }) {
            val r = try {
                engine.report(p, System.currentTimeMillis())
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                continue // 열어 보면 그 화면에서 오류를 알린다.
            }
            put(p) { it.copy(alias = r.alias, engine = engine.version, monthSay = r.month.say, monthUntil = r.month.until) }
        }
    }
}
