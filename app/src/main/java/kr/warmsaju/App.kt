package kr.warmsaju

import android.app.Application
import java.io.File
import kr.warmsaju.data.PeopleStore
import kr.warmsaju.data.SajuEngine
import kr.warmsaju.data.parsePlaces

class App : Application() {
    val engine by lazy { SajuEngine(assets) }
    val places by lazy { parsePlaces(assets.open("places.tsv").bufferedReader().readText()) }

    // 클라우드 백업과 기기 간 이전에서 빠지는 폴더에 둔다.
    val store by lazy { PeopleStore(File(noBackupFilesDir, "people.json")) }
}
