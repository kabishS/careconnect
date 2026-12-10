package com.careconnect.app

import android.content.Intent
import org.json.JSONObject

data class IncomingCallPayload(
    val reminderId: String,
    val title: String,
    val memberName: String,
    val callerName: String,
    val callerAvatarUrl: String,
    val category: String,
    val language: String,
    val messagePreview: String,
) {
    fun writeToIntent(intent: Intent): Intent = intent.apply {
        putExtra(EXTRA_REMINDER_ID, reminderId)
        putExtra(EXTRA_TITLE, title)
        putExtra(EXTRA_MEMBER_NAME, memberName)
        putExtra(EXTRA_CALLER_NAME, callerName)
        putExtra(EXTRA_CALLER_AVATAR, callerAvatarUrl)
        putExtra(EXTRA_CATEGORY, category)
        putExtra(EXTRA_LANGUAGE, language)
        putExtra(EXTRA_MESSAGE_PREVIEW, messagePreview)
    }

    companion object {
        const val EXTRA_REMINDER_ID = "extra_reminder_id"
        const val EXTRA_TITLE = "extra_title"
        const val EXTRA_MEMBER_NAME = "extra_member_name"
        const val EXTRA_CALLER_NAME = "extra_caller_name"
        const val EXTRA_CALLER_AVATAR = "extra_caller_avatar"
        const val EXTRA_CATEGORY = "extra_category"
        const val EXTRA_LANGUAGE = "extra_language"
        const val EXTRA_MESSAGE_PREVIEW = "extra_message_preview"

        fun fromIntent(intent: Intent?): IncomingCallPayload {
            return IncomingCallPayload(
                reminderId = intent?.getStringExtra(EXTRA_REMINDER_ID) ?: "",
                title = intent?.getStringExtra(EXTRA_TITLE) ?: "Voice Reminder",
                memberName = intent?.getStringExtra(EXTRA_MEMBER_NAME) ?: "Family Member",
                callerName = intent?.getStringExtra(EXTRA_CALLER_NAME) ?: "CareConnect",
                callerAvatarUrl = intent?.getStringExtra(EXTRA_CALLER_AVATAR) ?: "",
                category = intent?.getStringExtra(EXTRA_CATEGORY) ?: "medicine",
                language = intent?.getStringExtra(EXTRA_LANGUAGE) ?: "en",
                messagePreview = intent?.getStringExtra(EXTRA_MESSAGE_PREVIEW)
                    ?: "Scheduled CareConnect voice reminder.",
            )
        }

        fun fromMap(data: Map<String, String>): IncomingCallPayload {
            return IncomingCallPayload(
                reminderId = data["reminderId"] ?: "",
                title = data["title"] ?: "Voice Reminder",
                memberName = data["memberName"] ?: "Family Member",
                callerName = data["callerName"] ?: "CareConnect",
                callerAvatarUrl = data["callerAvatarUrl"] ?: "",
                category = data["category"] ?: "medicine",
                language = data["language"] ?: "en",
                messagePreview = data["messagePreview"] ?: "Scheduled CareConnect voice reminder.",
            )
        }

        fun fromJson(jsonStr: String): IncomingCallPayload {
            val obj = JSONObject(jsonStr)
            return IncomingCallPayload(
                reminderId = obj.optString("reminderId", ""),
                title = obj.optString("title", "Voice Reminder"),
                memberName = obj.optString("memberName", "Family Member"),
                callerName = obj.optString("callerName", "CareConnect"),
                callerAvatarUrl = obj.optString("callerAvatarUrl", ""),
                category = obj.optString("category", "medicine"),
                language = obj.optString("language", "en"),
                messagePreview = obj.optString(
                    "messagePreview",
                    "Scheduled CareConnect voice reminder.",
                ),
            )
        }
    }
}
