import type { Command } from '$lib/types'
import type { Browser } from 'wxt/browser'
import { MESSAGE_SCOPE, nativeBookmarks, nativePersistence } from '$lib/adapters/native'
import { loadSettings } from '$lib/config'
import { BookmarkCoordinator } from '$lib/coordinator'
import { applyLocale } from '$lib/locale'
import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'

const YOUTUBE_EMBED_RULE_ID = 1

function youtubeEmbedRefererRule(withInitiator: boolean): Browser.declarativeNetRequest.Rule {
  return {
    id: YOUTUBE_EMBED_RULE_ID,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        {
          header: 'referer',
          operation: 'set',
          value: /^[a-p]{32}$/.test(browser.runtime.id)
            ? `chrome-extension://${browser.runtime.id}/`
            : `moz-extension://${browser.runtime.id}/`,
        },
      ],
    },
    condition: {
      ...(withInitiator
        ? {
            initiatorDomains: [browser.runtime.id],
          }
        : {}),
      requestDomains: ['www.youtube-nocookie.com'],
      resourceTypes: ['sub_frame'],
    },
  }
}

function youtubeEmbedRefererRuleForExtensionInitiator(): Browser.declarativeNetRequest.Rule {
  return youtubeEmbedRefererRule(true)
}

function youtubeEmbedRefererRuleWithoutInitiatorDomain(): Browser.declarativeNetRequest.Rule {
  return youtubeEmbedRefererRule(false)
}

async function registerYoutubeEmbedRefererRule(): Promise<void> {
  const dnr = browser.declarativeNetRequest
  if (typeof dnr?.updateDynamicRules !== 'function')
    return
  try {
    await dnr.updateDynamicRules({
      removeRuleIds: [YOUTUBE_EMBED_RULE_ID],
      addRules: [
        youtubeEmbedRefererRuleForExtensionInitiator(),
      ],
    })
  }
  catch {
    try {
      await dnr.updateDynamicRules({
        removeRuleIds: [YOUTUBE_EMBED_RULE_ID],
        addRules: [
          youtubeEmbedRefererRuleWithoutInitiatorDomain(),
        ],
      })
    }
    catch (error) {
      console.warn('[youtube] Unable to register the embed Referer rule.', error)
    }
  }
}

export default defineBackground(() => {
  void registerYoutubeEmbedRefererRule()
  const settings = loadSettings()
  applyLocale(settings.language, { persist: false })
  const coordinator = new BookmarkCoordinator(nativeBookmarks(), nativePersistence(), settings)
  coordinator.subscribe((snapshot, sourceId) => {
    void browser.runtime.sendMessage({
      scope: MESSAGE_SCOPE,
      kind: 'changed',
      snapshot,
      source: sourceId,
    }).catch(() => undefined)
  })
  browser.runtime.onMessage.addListener((message: { scope?: string, kind?: string, command?: Command, source?: string }, sender, respond) => {
    if (sender.id !== browser.runtime.id || message?.scope !== MESSAGE_SCOPE || !['snapshot', 'execute'].includes(message.kind ?? ''))
      return false
    void (async () => {
      try {
        await coordinator.ready
        if (message.kind === 'snapshot')
          respond({ ok: true, snapshot: await coordinator.snapshot() })
        else if (message.command)
          respond({ ok: true, result: await coordinator.execute(message.command, message.source) })
        else respond({ ok: false, error: 'Missing bookmark command.' })
      }
      catch (error) {
        respond({
          ok: false,
          error: error instanceof Error
            ? error.message
            : 'The bookmark operation failed.',
        })
      }
    })()
    return true
  })
})
