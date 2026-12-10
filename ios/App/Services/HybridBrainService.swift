import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Hybrid AI fallback when a voice request is outside the instant local router.
enum HybridBrainService {
    static func respond(to query: String, settings: PersonalSettings) async -> String {
        let systemPrompt = """
        You are EDITH, \(settings.ownerName)'s personal phone assistant.
        Currently EDITH is in Music-First mode (play, pause, skip, previous, volume, what's playing, and cross-device EDITH Link).
        Reply in one crisp, spoken sentence (under 22 words).
        """

        switch settings.aiProvider {
        case .localOnly:
            return "I'm in Music-first offline mode. Say pause, play, next song, previous, or volume."
        case .appleOnDevice:
            #if canImport(FoundationModels)
            if #available(iOS 26.0, *) {
                do {
                    let session = LanguageModelSession(instructions: systemPrompt)
                    let reply = try await session.respond(to: query)
                    return reply.content
                } catch {
                    return "On-device model unavailable right now."
                }
            }
            #endif
            return "Apple on-device intelligence requires iOS 26 or switch to Gemini, Claude, or OpenAI in Settings."
        case .gemini:
            return await callGemini(query: query, system: systemPrompt, apiKey: settings.geminiKey)
        case .claude:
            return await callClaude(query: query, system: systemPrompt, apiKey: settings.anthropicKey)
        case .openai:
            return await callOpenAI(query: query, system: systemPrompt, apiKey: settings.openAIKey)
        }
    }

    private static func callGemini(query: String, system: String, apiKey: String) async -> String {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { return "Add your Gemini API key in Settings." }
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=\(key)") else {
            return "Invalid Gemini URL."
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "systemInstruction": ["parts": [["text": system]]],
            "contents": [["parts": [["text": query]]]]
        ]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            if let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let candidates = json["candidates"] as? [[String: Any]],
               let content = candidates.first?["content"] as? [String: Any],
               let parts = content["parts"] as? [[String: Any]],
               let text = parts.first?["text"] as? String {
                return text
            }
        } catch {}
        return "Could not reach Gemini right now."
    }

    private static func callClaude(query: String, system: String, apiKey: String) async -> String {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { return "Add your Anthropic API key in Settings." }
        var req = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!)
        req.httpMethod = "POST"
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        let body: [String: Any] = [
            "model": "claude-haiku-4-5",
            "max_tokens": 120,
            "system": system,
            "messages": [["role": "user", "content": query]]
        ]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            if let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let content = json["content"] as? [[String: Any]],
               let text = content.first?["text"] as? String {
                return text
            }
        } catch {}
        return "Could not reach Claude right now."
    }

    private static func callOpenAI(query: String, system: String, apiKey: String) async -> String {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { return "Add your OpenAI API key in Settings." }
        var req = URLRequest(url: URL(string: "https://api.openai.com/v1/chat/completions")!)
        req.httpMethod = "POST"
        req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        let body: [String: Any] = [
            "model": "gpt-4o-mini",
            "max_tokens": 120,
            "messages": [
                ["role": "system", "content": system],
                ["role": "user", "content": query]
            ]
        ]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            if let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let choices = json["choices"] as? [[String: Any]],
               let msg = choices.first?["message"] as? [String: Any],
               let text = msg["content"] as? String {
                return text
            }
        } catch {}
        return "Could not reach OpenAI right now."
    }
}
