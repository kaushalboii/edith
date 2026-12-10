package com.kaushal.personal.edith.services

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

object HybridBrainClient {
    suspend fun respond(query: String, settings: PersonalSettings): String = withContext(Dispatchers.IO) {
        val system = "You are EDITH, ${settings.ownerName}'s personal assistant in Music-first mode. Reply in one crisp spoken sentence under 22 words."
        when (settings.aiProvider) {
            AiProviderChoice.LOCAL_ONLY ->
                "I'm in Music-first offline mode. Say pause, play, next song, previous, or volume."
            AiProviderChoice.GEMINI -> callGemini(query, system, settings.geminiKey)
            AiProviderChoice.CLAUDE -> callClaude(query, system, settings.anthropicKey)
            AiProviderChoice.OPENAI -> callOpenAI(query, system, settings.openAIKey)
        }
    }

    private fun callGemini(query: String, system: String, apiKey: String): String {
        val key = apiKey.trim()
        if (key.isEmpty()) return "Add your Gemini API key in Settings."
        return try {
            val url = URL("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$key")
            val body = JSONObject()
                .put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", system))))
                .put("contents", JSONArray().put(JSONObject().put("parts", JSONArray().put(JSONObject().put("text", query)))))
            val resp = postJson(url, body, emptyMap())
            resp.getJSONArray("candidates").getJSONObject(0)
                .getJSONObject("content").getJSONArray("parts")
                .getJSONObject(0).getString("text")
        } catch (_: Exception) {
            "Could not reach Gemini right now."
        }
    }

    private fun callClaude(query: String, system: String, apiKey: String): String {
        val key = apiKey.trim()
        if (key.isEmpty()) return "Add your Anthropic API key in Settings."
        return try {
            val url = URL("https://api.anthropic.com/v1/messages")
            val body = JSONObject()
                .put("model", "claude-haiku-4-5")
                .put("max_tokens", 120)
                .put("system", system)
                .put("messages", JSONArray().put(JSONObject().put("role", "user").put("content", query)))
            val resp = postJson(url, body, mapOf("x-api-key" to key, "anthropic-version" to "2023-06-01"))
            resp.getJSONArray("content").getJSONObject(0).getString("text")
        } catch (_: Exception) {
            "Could not reach Claude right now."
        }
    }

    private fun callOpenAI(query: String, system: String, apiKey: String): String {
        val key = apiKey.trim()
        if (key.isEmpty()) return "Add your OpenAI API key in Settings."
        return try {
            val url = URL("https://api.openai.com/v1/chat/completions")
            val messages = JSONArray()
                .put(JSONObject().put("role", "system").put("content", system))
                .put(JSONObject().put("role", "user").put("content", query))
            val body = JSONObject().put("model", "gpt-4o-mini").put("max_tokens", 120).put("messages", messages)
            val resp = postJson(url, body, mapOf("Authorization" to "Bearer $key"))
            resp.getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content")
        } catch (_: Exception) {
            "Could not reach OpenAI right now."
        }
    }

    private fun postJson(url: URL, body: JSONObject, headers: Map<String, String>): JSONObject {
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 6000
            readTimeout = 8000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        return JSONObject(conn.inputStream.bufferedReader().readText())
    }
}
