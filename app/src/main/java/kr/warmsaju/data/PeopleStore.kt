package kr.warmsaju.data

import java.io.File
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
private data class PeopleFile(val version: Int = 1, val people: List<Person>)

/** 저장한 사람 목록. 쓰다가 꺼져도 앞 내용이 남도록 새 파일을 다 쓴 뒤 바꿔치기한다. */
class PeopleStore(private val file: File) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    /** 읽지 못한 파일은 지우지 않고 옆에 남긴다. 그때 broken이 true다. */
    data class Loaded(val people: List<Person>, val broken: Boolean)

    fun load(): Loaded {
        if (!file.exists()) return Loaded(emptyList(), false)
        return try {
            Loaded(json.decodeFromString<PeopleFile>(file.readText()).people, false)
        } catch (_: IllegalArgumentException) {
            Files.move(file.toPath(), File(file.path + ".broken-" + System.currentTimeMillis()).toPath())
            Loaded(emptyList(), true)
        }
    }

    fun save(people: List<Person>) {
        val next = File(file.path + ".new")
        FileOutputStream(next).use {
            it.write(json.encodeToString(PeopleFile(people = people)).toByteArray())
            it.fd.sync()
        }
        Files.move(next.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
    }
}
