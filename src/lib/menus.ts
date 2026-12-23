import type { DialogSpec } from '$lib/components/organisms/editor/dialog-spec'
import type { Settings } from '$lib/config'
import type { IconName } from '$lib/icons'
import type { BookmarkNode, BookmarkTileView, Command, FolderTileView, GroupView, TileView } from '$lib/types'
import { BACKGROUND_DEFAULTS } from '$lib/config'
import { getT } from '$lib/locale'

const t = () => getT().menus

export interface MenuItem {
  label: string
  icon: IconName
  action: () => void
  disabled?: boolean
  danger?: boolean
  separator?: boolean
  checked?: boolean
}

export interface MenuCallbacks {
  open: (url: string, disposition: 'tab' | 'window') => void
  edit: (spec: DialogSpec) => void
  copy: (id: string) => void
  execute: (command: Command) => Promise<boolean>
  clearSelection: () => void
}

export interface GroupMenuInput {
  node: BookmarkNode | undefined
  group: GroupView | undefined
  convertible?: boolean
  callbacks: MenuCallbacks
}

export interface BoardMenuInput {
  groups: GroupView[]
  selectedId: string | null
  contextId: string
  defaultFolder: string
  shaderBackground?: Settings['background'] & { type: 'shader' }
  youtubeBackground?: Settings['background'] & { type: 'youtube' }
  imageActive: boolean
  callbacks: MenuCallbacks
}

function openInNewTabItem(tile: BookmarkTileView, callbacks: MenuCallbacks): MenuItem {
  return {
    label: t().openInNewTab(),
    icon: 'openTab',
    action: () => { void callbacks.open(tile.url, 'tab') },
  }
}

function openInNewWindowItem(tile: BookmarkTileView, callbacks: MenuCallbacks): MenuItem {
  return {
    label: t().openInNewWindow(),
    icon: 'openWindow',
    action: () => { void callbacks.open(tile.url, 'window') },
  }
}

function copyWebsiteAddressItem(tile: BookmarkTileView, callbacks: MenuCallbacks): MenuItem {
  return {
    label: t().copyWebsiteAddress(),
    icon: 'copy',
    action: () => { void callbacks.copy(tile.id) },
  }
}

function moveToFolderItem(id: string, label: string, disabled: boolean, callbacks: MenuCallbacks): MenuItem {
  return {
    label,
    icon: 'folderArrowRight',
    disabled,
    action: () => callbacks.edit({ kind: 'move', id }),
  }
}

function renameFolderItem(
  id: string,
  label: string,
  disabled: boolean,
  callbacks: MenuCallbacks,
): MenuItem {
  return {
    label,
    icon: 'edit',
    separator: true,
    disabled,
    action: () => callbacks.edit({ kind: 'rename', id }),
  }
}

function customizeTileItem(id: string, callbacks: MenuCallbacks, separator = false): MenuItem {
  return {
    label: t().customizeTile(),
    icon: 'customize',
    separator,
    action: () => callbacks.edit({ kind: 'appearance', id }),
  }
}

export interface TileMenuOptions {
  marked?: boolean
}

export function buildTileMenuItems(
  tile: TileView | undefined,
  callbacks: MenuCallbacks,
  options: TileMenuOptions = {},
): MenuItem[] {
  if (!tile)
    return []
  if (tile.kind === 'folder')
    return buildFolderTileMenuItems(tile, callbacks, options)
  return [
    openInNewTabItem(tile, callbacks),
    openInNewWindowItem(tile, callbacks),
    {
      label: t().editBookmark(),
      icon: 'edit',
      separator: true,
      disabled: !tile.writable,
      action: () => callbacks.edit({ kind: 'bookmark', id: tile.id }),
    },
    moveToFolderItem(tile.id, t().moveToFolder(), !tile.writable, callbacks),
    customizeTileItem(tile.id, callbacks),
    copyWebsiteAddressItem(tile, callbacks),
    {
      label: t().deleteBookmark(),
      icon: 'delete',
      separator: true,
      danger: true,
      disabled: !tile.writable,
      action: () => { void callbacks.execute({ type: 'node.remove', id: tile.id }) },
    },
  ]
}

function viewAsGroupItem(id: string, callbacks: MenuCallbacks): MenuItem {
  return {
    label: t().viewFolderAsGroup(),
    icon: 'folder',
    action: () => {
      void callbacks.execute({ type: 'group.set', id, marked: true })
    },
  }
}

function viewAsTileItem(id: string, callbacks: MenuCallbacks): MenuItem {
  return {
    label: t().viewFolderAsTile(),
    icon: 'folderArrowRight',
    action: () => {
      void callbacks.execute({ type: 'group.set', id, marked: false })
    },
  }
}

export function buildGroupMenuItems(input: GroupMenuInput): MenuItem[] {
  const { node, group, convertible = true, callbacks } = input
  if (!node)
    return []
  const conversion = convertible
    ? group?.marked
      ? [
          viewAsTileItem(node.id, callbacks),
        ]
      : [
          viewAsGroupItem(node.id, callbacks),
        ]
    : []
  return [
    {
      label: t().addBookmarkHere(),
      icon: 'addBookmark',
      disabled: !group?.writable,
      action: () => callbacks.edit({ kind: 'bookmark', parentId: node.id }),
    },
    {
      label: t().createChildFolder(),
      icon: 'folderAdd',
      disabled: !group?.writable,
      action: () => callbacks.edit({ kind: 'folder', parentId: node.id }),
    },
    renameFolderItem(node.id, t().renameGroup(), !group?.mutable, callbacks),
    moveToFolderItem(node.id, t().moveGroup(), !group?.mutable, callbacks),
    ...conversion,
    {
      label: t().deleteGroup(),
      icon: 'delete',
      separator: true,
      danger: true,
      disabled: !group?.mutable,
      action: () => callbacks.edit({ kind: 'delete', id: node.id }),
    },
    {
      label: t().appearanceSettings(),
      icon: 'settings',
      separator: true,
      action: () => callbacks.edit({ kind: 'settings' }),
    },
  ]
}

export function buildBoardMenuItems(input: BoardMenuInput): MenuItem[] {
  const {
    groups,
    selectedId,
    contextId,
    defaultFolder,
    shaderBackground,
    youtubeBackground,
    imageActive,
    callbacks,
  } = input
  const parentId = groups.find(item => item.id === contextId && item.writable)?.id ?? defaultFolder
  const items: MenuItem[] = [
    {
      label: t().addBookmark(),
      icon: 'addBookmark',
      disabled: parentId.length === 0,
      action: () => callbacks.edit({ kind: 'bookmark', parentId }),
    },
    {
      label: t().createFolder(),
      icon: 'folderAdd',
      disabled: parentId.length === 0,
      action: () => callbacks.edit({ kind: 'folder', parentId }),
    },
  ]
  if (selectedId !== null) {
    items.push({
      label: t().clearSelection(),
      icon: 'close',
      separator: true,
      action: () => callbacks.clearSelection(),
    })
  }
  items.push(
    {
      label: t().appearanceSettings(),
      icon: 'settings',
      separator: true,
      action: () => callbacks.edit({ kind: 'settings' }),
    },
  )
  const animatedBackground = shaderBackground ?? youtubeBackground
  if (animatedBackground) {
    const paused = animatedBackground.paused === true
    items.push({
      label: t().pauseAnimatedBackground(),
      icon: 'pause',
      separator: true,
      checked: paused,
      action: () => {
        void callbacks.execute({
          type: 'settings.update',
          patch: {
            background: { ...animatedBackground, paused: !paused },
          },
        })
      },
    })
  }
  if (imageActive) {
    items.push({
      label: t().turnOffBackgroundImage(),
      icon: 'close',
      separator: true,
      action: () => {
        void callbacks.execute({
          type: 'settings.update',
          patch: {
            background: { ...BACKGROUND_DEFAULTS.color },
          },
        })
      },
    })
  }
  return items
}

function buildFolderTileMenuItems(
  tile: FolderTileView | undefined,
  callbacks: MenuCallbacks,
  options: TileMenuOptions,
): MenuItem[] {
  if (!tile)
    return []
  return [
    moveToFolderItem(tile.id, t().moveToFolder(), !tile.writable, callbacks),
    renameFolderItem(tile.id, t().renameFolder(), !tile.writable, callbacks),
    customizeTileItem(tile.id, callbacks, true),
    options.marked
      ? viewAsTileItem(tile.id, callbacks)
      : viewAsGroupItem(tile.id, callbacks),
  ]
}

export function buildAppBarMenuItems(
  tile: TileView | undefined,
  callbacks: MenuCallbacks,
  options: TileMenuOptions = {},
): MenuItem[] {
  if (!tile)
    return []
  if (tile.kind === 'folder') {
    return [
      customizeTileItem(tile.id, callbacks),
      options.marked
        ? viewAsTileItem(tile.id, callbacks)
        : viewAsGroupItem(tile.id, callbacks),
    ]
  }
  return [
    openInNewTabItem(tile, callbacks),
    openInNewWindowItem(tile, callbacks),
    copyWebsiteAddressItem(tile, callbacks),
    customizeTileItem(tile.id, callbacks, true),
  ]
}
