package kr.warmsaju.data

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
private data class PeopleFile(val version: Int = 1, val people: List<Person>)

/** 저장한 사람 목록. 쓰다가 꺼져도 앞 내용이 남도록 새 파일을 다 쓴 뒤 바꿔치기한다. */
class PeopleStore(private val file: File) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    /** 읽지 못한 파일은 지우지 않고 옆에 남긴다. 사용자가 보내거나 지울 때까지 broken에 담아 알린다. */
    data class Loaded(val people: List<Person>, val broken: List<File>)

    private var locked = false
    private fun broken() = file.absoluteFile.parentFile?.listFiles { f -> f.name.startsWith(file.name + ".broken-") }.orEmpty().toList()

    fun load(): Loaded {
        val people = if (!file.exists()) emptyList() else try {
            json.decodeFromString<PeopleFile>(file.readText()).people
        } catch (e: Exception) {
            if (e !is IllegalArgumentException && e !is IOException) throw e
            // 옮기지도 못하면 빈 목록으로 덮지 않도록 저장을 막는다.
            locked = runCatching { Files.move(file.toPath(), File(file.path + ".broken-" + System.currentTimeMillis()).toPath()) }.isFailure
            emptyList()
        }
        return Loaded(people, broken())
    }

    fun save(people: List<Person>) {
        if (locked) throw IOException("읽지 못한 목록이 그대로 있다")
        val next = File(file.path + ".new")
        FileOutputStream(next).use {
            it.write(json.encodeToString(PeopleFile(people = people)).toByteArray())
            it.fd.sync()
        }
        Files.move(next.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
    }
}
