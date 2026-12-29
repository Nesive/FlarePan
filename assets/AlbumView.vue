<template>
  <div class="alb">
    <!-- 相册页封面横幅：访客输码进入后与主人同看封面（输码前
         服务端不下发任何封面数据）；访客多只读/下载徽章。 -->
    <div class="alb-hero">
      <img v-if="bannerKey" class="alb-hero-img" :src="bannerSrc" alt="" fetchpriority="high" decoding="async" @error="onBannerError" />
      <div class="alb-hero-text">
        <div v-if="shareMode" class="alb-crumb alb-hero-crumb">分享相册 · 访客视角</div>
        <h1>{{ album.title || folderName }}</h1>
        <p v-if="album.subtitle" class="alb-hero-sub">{{ album.subtitle }}</p>
        <div class="alb-hero-meta">
          <span class="alb-chip"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="2.5"/><circle cx="8.6" cy="10" r="1.7"/><path d="m5 18 4.6-4.6 3 3L16 13l3 3.4"/></svg><b>{{ photos.length }}</b> 照片</span>
          <span class="alb-chip"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/></svg><b>{{ videos.length }}</b> 视频</span>
          <span v-if="dateRange" class="alb-chip">{{ dateRange }}</span>
          <span v-if="!shareMode" class="alb-chip">{{ album.path }}</span>
          <span v-if="album.inherited && !shareMode" class="alb-chip">继承自上级相册</span>
          <template v-if="shareMode">
            <span class="alb-chip">只读</span>
            <span class="alb-chip">{{ canDownload ? '可下载原图' : '仅在线查看' }}</span>
          </template>
        </div>
      </div>
    </div>
    <!-- 三视图栏主人与分享访客都显示：此前 v-if="!shareMode"
         把整栏藏掉，访客（macOS Safari 打开分享链接时）看不到
         瀑布流/时间线/沉浸放映切换。 -->
    <div class="alb-toolbar">
      <div class="alb-seg" role="group" aria-label="相册视图">
        <button type="button" :class="{ on: view === 'waterfall' }" @click="setView('waterfall')"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="11" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="17" width="7" height="3" rx="1.4"/></svg>瀑布流</button>
        <button type="button" :class="{ on: view === 'timeline' }" @click="setView('timeline')"><svg viewBox="0 0 24 24"><path d="M6 3v18"/><circle cx="6" cy="7" r="2"/><circle cx="6" cy="16.5" r="2"/><path d="M11 7h9M11 16.5h6"/></svg>时间线</button>
        <button type="button" @click="startShow"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="13" rx="2.5"/><path d="m10.5 9 4.5 2.5-4.5 2.5Z"/><path d="M8.5 21h7"/></svg>沉浸放映</button>
      </div>
      <button v-if="canDownload" type="button" class="alb-select-btn" :class="{ on: selectMode }" @click="toggleSelectMode">{{ selectMode ? '取消选择' : '多选保存' }}</button>
      <span class="alb-spacer"></span>
      <span v-if="backfillTotal && !shareMode" class="alb-sort-note">正在生成缩略图 {{ backfillDone }}/{{ backfillTotal }}</span>
      <span class="alb-sort-note"><svg viewBox="0 0 24 24"><path d="M7 4v13m0 0L3.8 13.8M7 17l3.2-3.2M17 20V7m0 0 3.2 3.2M17 7l-3.2 3.2"/></svg>{{ sortLabel }}</span>
    </div>

    <div v-if="view === 'waterfall'" class="alb-masonry">
      <button v-for="(f, i) in visibleMedia" :key="f.key" type="button" class="alb-tile"
        :style="{ '--i': i }" :aria-label="baseName(f.key)" @click="tileClick(f)">
        <img v-if="isPhoto(f) && !isHeic(f)" :src="thumbUrl(f)" :alt="baseName(f.key)" :loading="i < 6 ? 'eager' : 'lazy'" :fetchpriority="i < 2 ? 'high' : 'auto'" decoding="async" :width="tileW(f)" :height="tileH(f)" @load="onTileLoad(f, $event)" />
        <img v-else-if="isVideo(f) && posterUrl(f)" :src="posterUrl(f)" :alt="baseName(f.key)" loading="lazy" decoding="async" />
        <video v-else-if="isVideo(f)" :src="rawUrl(f.key) + '#t=0.1'" preload="metadata" muted playsinline @loadedmetadata="onVideoMeta(f, $event)"></video>
        <span v-else class="alb-placeholder"><span>{{ extOf(f.key).toUpperCase() }}</span><small>此格式浏览器不支持预览，可下载原图</small></span>
        <span v-if="album.coverKey && f.key === album.coverKey" class="alb-cover-flag"><svg viewBox="0 0 24 24"><path d="m12 4 2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 15.8l-4.6 2.5.9-5.2L4.5 9.5l5.2-.7Z"/></svg>封面</span>
        <span v-if="isVideo(f)" class="alb-play-orb"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5Z"/></svg></span>
        <span v-if="isVideo(f)" class="alb-dur"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5Z"/></svg>{{ durations[f.key] || '视频' }}</span>
        <span v-if="selectMode" class="alb-check" :class="{ on: selectedKeys[f.key] }"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>
        <span class="alb-shade"></span>
        <span class="alb-cap"><span class="alb-cap-t">{{ baseName(f.key) }}</span><span class="alb-cap-d">{{ capDate(f) }}</span></span>
      </button>
      <div v-if="!media.length" class="alb-empty">这个相册里还没有照片或视频</div>
      <div v-if="hasMore" class="alb-more" ref="moreSentinel">
        <button type="button" @click="showMore">显示更多（已显示 {{ visibleMedia.length }} / {{ media.length }}）</button>
      </div>
    </div>

    <div v-else-if="view === 'timeline'" class="alb-timeline">
      <div class="alb-anchors">
        <button v-for="(g, gi) in timelineGroups" :key="g.label" type="button" @click="scrollToGroup(gi)">{{ g.label }} · {{ g.items.length }}</button>
      </div>
      <section v-for="(g, gi) in timelineGroups" :key="g.label" class="alb-tl-group" :id="'alb-tl-' + gi">
        <div class="alb-tl-head"><h2>{{ g.label }}</h2><span>{{ g.items.length }} 项</span></div>
        <div class="alb-tl-grid">
          <button v-for="(f, i) in g.items" :key="f.key" type="button" class="alb-tile alb-tile-tl"
            :class="{ wide: ratios[f.key] > 1.45 }" :style="{ '--i': i }"
            :aria-label="baseName(f.key)" @click="tileClick(f)">
            <img v-if="isPhoto(f) && !isHeic(f)" :src="thumbUrl(f)" :alt="baseName(f.key)" :loading="i < 6 ? 'eager' : 'lazy'" :fetchpriority="i < 2 ? 'high' : 'auto'" decoding="async" :width="tileW(f)" :height="tileH(f)" @load="onTileLoad(f, $event)" />
            <img v-else-if="isVideo(f) && posterUrl(f)" :src="posterUrl(f)" :alt="baseName(f.key)" loading="lazy" decoding="async" />
        <video v-else-if="isVideo(f)" :src="rawUrl(f.key) + '#t=0.1'" preload="metadata" muted playsinline @loadedmetadata="onVideoMeta(f, $event)"></video>
            <span v-else class="alb-placeholder"><span>{{ extOf(f.key).toUpperCase() }}</span></span>
            <span v-if="album.coverKey && f.key === album.coverKey" class="alb-cover-flag"><svg viewBox="0 0 24 24"><path d="m12 4 2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 15.8l-4.6 2.5.9-5.2L4.5 9.5l5.2-.7Z"/></svg>封面</span>
            <span v-if="isVideo(f)" class="alb-play-orb"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5Z"/></svg></span>
            <span v-if="isVideo(f)" class="alb-dur"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5Z"/></svg>{{ durations[f.key] || '视频' }}</span>
            <span v-if="selectMode" class="alb-check" :class="{ on: selectedKeys[f.key] }"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>
        <span class="alb-shade"></span>
            <span class="alb-cap"><span class="alb-cap-t">{{ baseName(f.key) }}</span><span class="alb-cap-d">{{ capDate(f) }}</span></span>
          </button>
        </div>
      </section>
      <div v-if="!media.length" class="alb-empty">这个相册里还没有照片或视频</div>
      <div v-if="hasMore" class="alb-more" ref="moreSentinel">
        <button type="button" @click="showMore">显示更多（已显示 {{ visibleMedia.length }} / {{ media.length }}）</button>
      </div>
    </div>

    <div v-if="folders.length || otherFiles.length" class="alb-other">
      <div class="alb-other-head">其他文件</div>
      <div v-if="folders.length" class="alb-subfolders">
        <button v-for="folder in folders" :key="folder" type="button" class="alb-subfolder" @click="$emit('open-folder', folder)">
          <span v-if="albumFolders[folder] && albumFolders[folder].covers && albumFolders[folder].covers.length" class="file-icon tile-album alb-card-collage" aria-hidden="true">
            <img v-for="(c, ci) in albumFolders[folder].covers" :key="c" :src="(albumFolders[folder].coverThumbs && albumFolders[folder].coverThumbs[ci]) || rawUrl(c)" alt="" loading="lazy" decoding="async" />
            <span class="alb-card-corner"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="15" rx="2.5"/><circle cx="8.6" cy="10" r="1.7"/><path d="m5 18 4.6-4.6 3 3L16 13l3 3.4"/></svg></span>
          </span>
          <span v-else class="file-icon tile-folder" aria-hidden="true"><svg viewBox="0 0 576 512" width="36" height="36"><path d="M384 480l48 0c11.4 0 21.9-6 27.6-15.9l112-192c5.8-9.9 5.8-22.1 .1-32.1S555.5 224 544 224l-400 0c-11.4 0-21.9 6-27.6 15.9L48 357.1 48 96c0-8.8 7.2-16 16-16l117.5 0c4.2 0 8.3 1.7 11.3 4.7l26.5 26.5c21 21 49.5 32.8 79.2 32.8L416 144c8.8 0 16 7.2 16 16l0 32 48 0 0-32c0-35.3-28.7-64-64-64L298.5 96c-17 0-33.3-6.7-45.3-18.7L226.7 50.7c-12-12-28.3-18.7-45.3-18.7L64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l23.7 0L384 480z"/></svg></span>
          <span class="alb-subfolder-text">
            <span class="alb-subfolder-name">{{ albumFolders[folder] && albumFolders[folder].title ? albumFolders[folder].title : baseName(folder.replace(/\/$/, '')) }}<span v-if="albumFolders[folder]" class="alb-badge-solid">相册</span></span>
            <span v-if="albumFolders[folder]" class="alb-subfolder-sub">{{ albumFolders[folder].photos }} 照片 · {{ albumFolders[folder].videos }} 视频</span>
          </span>
        </button>
      </div>
      <ul v-if="otherFiles.length" class="alb-other-list">
        <li v-for="f in otherFiles" :key="f.key">
          <button type="button" @click="$emit('open-other', f)">{{ baseName(f.key) }}</button>
          <span>{{ formatSize(f.size) }}</span>
        </li>
      </ul>
    </div>

    <!-- 单张查看器（原型 viewer）：Teleport 到 body，避免玻璃面板
         backdrop-filter 把 fixed 困在面板内。 -->
    <Teleport to="body">
    <div v-if="viewerIndex >= 0 && current" class="alb-viewer" role="dialog" aria-modal="true" aria-label="照片查看器"
      @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd">
      <div class="alb-ov-top">
        <span class="alb-counter">{{ viewerIndex + 1 }} / {{ media.length }}</span>
        <span class="alb-ov-fname">{{ baseName(current.key) }}</span>
        <span class="alb-spacer"></span>
        <template v-if="isPhoto(current) && !isHeic(current)">
          <button type="button" class="alb-icon-btn" aria-label="缩小" @click="zoom = Math.max(1, +(zoom - 0.25).toFixed(2))"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
          <button type="button" class="alb-icon-btn" aria-label="放大" @click="zoom = Math.min(4, +(zoom + 0.25).toFixed(2))"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
        </template>
        <button type="button" class="alb-icon-btn" aria-label="关闭查看器" @click="closeViewer"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="alb-stage" @wheel.prevent="onWheel">
        <button type="button" class="alb-icon-btn alb-nav alb-prev" aria-label="上一张" @click="step(-1)"><svg viewBox="0 0 24 24"><path d="m14.5 5.5-6 6.5 6 6.5"/></svg></button>
        <div class="alb-frame">
          <img v-if="isPhoto(current) && !isHeic(current)" :key="current.key" class="alb-main" :class="slideClass" :src="viewerUrl" :alt="baseName(current.key)" fetchpriority="high" decoding="async"
            :style="{ transform: 'scale(' + zoom + ') translate(' + panX + 'px,' + panY + 'px)' }"
            @dblclick="zoom = zoom > 1 ? 1 : 2"
            @pointerdown="onPanStart" @pointermove="onPanMove" @pointerup="onPanEnd" draggable="false" />
          <video v-else-if="isVideo(current)" :key="current.key" class="alb-main-video" :src="rawUrl(current.key)" controls autoplay playsinline @loadedmetadata="onVideoMeta(current, $event)"></video>
          <div v-else class="alb-placeholder alb-placeholder-lg">
            <span>{{ extOf(current.key).toUpperCase() }}</span>
            <small>此格式浏览器不支持预览{{ canDownload ? '，可下载原图查看' : '' }}</small>
          </div>
        </div>
        <button type="button" class="alb-icon-btn alb-nav alb-next" aria-label="下一张" @click="step(1)"><svg viewBox="0 0 24 24"><path d="m9.5 5.5 6 6.5-6 6.5"/></svg></button>
      </div>
      <div class="alb-exifbar">
        <div class="alb-exif-item"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg><span><small>拍摄时间</small>{{ exifDateText }}</span></div>
        <div class="alb-exif-item"><svg viewBox="0 0 24 24"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2L9 4.5h6L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5Z"/><circle cx="12" cy="13" r="3.4"/></svg><span><small>设备</small>{{ exifDeviceText }}</span></div>
        <div v-if="exifPlaceText" class="alb-exif-item"><svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.4-6.5-10.4A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.6C18.5 15.6 12 21 12 21Z"/><circle cx="12" cy="10.4" r="2.3"/></svg><span><small>地点</small>{{ exifPlaceText }}</span></div>
        <div class="alb-exif-item"><svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v4h4"/></svg><span><small>文件</small>{{ formatSize(current.size) }}<template v-if="isVideo(current) && durations[current.key]"> · {{ durations[current.key] }}</template></span></div>
        <div class="alb-exif-actions">
          <button v-if="canDownload" type="button" class="alb-act primary" @click="saveCurrent"><svg viewBox="0 0 24 24"><path d="M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5M4.5 19.5h15"/></svg>保存原图</button>
          <button type="button" class="alb-act" @click="$emit('copy-link', current)"><svg viewBox="0 0 24 24"><path d="M10.5 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 1 0-5.7-5.7l-1.5 1.5"/><path d="M13.5 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 1 0 5.7 5.7l1.5-1.5"/></svg>复制链接</button>
          <button v-if="canManage && isPhoto(current)" type="button" class="alb-act" @click="setCover(current)"><svg viewBox="0 0 24 24"><path d="m12 4 2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 15.8l-4.6 2.5.9-5.2L4.5 9.5l5.2-.7Z"/></svg>设为封面</button>
        </div>
      </div>
      <div v-if="saveHint" class="alb-save-hint" @click="saveHint = false">
        <span class="alb-save-ring"><i></i></span>
        <b>长按图片保存到相册</b>
        <small>在弹出的菜单里选择「保存图片」</small>
      </div>
      <div v-if="coverMsg" class="alb-toast">{{ coverMsg }}</div>
    </div>

    </Teleport>
    <Teleport to="body">
      <div v-if="selectMode" class="alb-batch-bar" role="region" aria-label="批量保存">
        <span>已选 {{ selectedCount }} 张</span>
        <button type="button" class="alb-batch-clear" @click="selectedKeys = {}">清空</button>
        <button type="button" class="alb-batch-save" :disabled="!selectedCount" @click="saveSelected">保存已选</button>
      </div>
      <div v-if="batchSheet" class="alb-batch-sheet" role="dialog" aria-modal="true" aria-label="批量保存说明">
        <div class="alb-batch-shade" @click="batchSheet = false"></div>
        <div class="alb-batch-card">
          <h2>微信内逐张保存</h2>
          <p>微信里无法一次保存多张。点「开始逐张保存」后，长按图片保存到相册，再滑到下一张。</p>
          <div class="alb-batch-actions">
            <button type="button" class="alb-batch-ghost" @click="batchSheet = false">取消</button>
            <button type="button" class="alb-batch-save" @click="startBatchSave">开始逐张保存</button>
          </div>
        </div>
      </div>
      <div v-if="saveToast" class="alb-save-toast" role="status">{{ saveToast }}</div>
    </Teleport>
    <!-- 沉浸放映（原型 slideshow）：双层交叉淡入 + Ken Burns + 分段进度 -->
    <Teleport to="body">
    <div v-if="showOn && showCurrent" class="alb-show" ref="showBox" role="dialog" aria-modal="true" aria-label="沉浸放映" @pointerdown="onShowTap">
      <div class="alb-show-stage">
        <div v-for="layer in [0, 1]" :key="layer" class="alb-show-layer" :class="{ on: showLayer === layer, alt: layer === 1 }">
          <template v-if="showLayers[layer]">
            <video v-if="isVideo(showLayers[layer]) && !showSrcs[layer]" :key="showLayers[layer].key" :src="rawUrl(showLayers[layer].key)" :poster="posterUrl(showLayers[layer])" autoplay muted loop playsinline @canplay="onShowReady(layer)" @error="onShowVideoError(layer)"></video>
            <img v-else :key="showLayers[layer].key" :src="showSrcs[layer] || medUrl(showLayers[layer])" :alt="baseName(showLayers[layer].key)" decoding="async" @error="onShowImgError(layer)" />
          </template>
        </div>
      </div>
      <div class="alb-show-shade"></div>
      <div v-if="showLoading" class="alb-show-loading" role="status"><i></i><span>正在加载…</span></div>
      <div v-if="showError" class="alb-show-error" role="alert">
        <p>这张照片加载失败</p>
        <div>
          <button type="button" @click="retryShow">重试</button>
          <button type="button" @click="stepShow(1)">下一张</button>
        </div>
      </div>
      <div class="alb-ov-top alb-show-top">
        <span class="alb-counter">{{ showIndex + 1 }} / {{ showList.length }}</span>
        <span class="alb-ov-fname">{{ album.title || folderName }}</span>
        <span class="alb-spacer"></span>
        <button type="button" class="alb-icon-btn" aria-label="退出放映" @click="stopShow"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="alb-show-cap" :key="showCurrent.key">
        <div class="alb-show-cap-a">{{ baseName(showCurrent.key) }}</div>
        <div class="alb-show-cap-b">{{ capDate(showCurrent) }}<template v-if="isVideo(showCurrent)"> · 视频 {{ durations[showCurrent.key] || '' }}</template></div>
      </div>
      <div class="alb-show-bar">
        <button type="button" class="alb-icon-btn" aria-label="上一张" @click="stepShow(-1)"><svg viewBox="0 0 24 24"><path d="m14.5 5.5-6 6.5 6 6.5"/></svg></button>
        <button type="button" class="alb-icon-btn" :aria-label="showPaused ? '继续放映' : '暂停放映'" @click="toggleShowPause">
          <svg v-if="showPaused" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5Z"/></svg>
          <svg v-else viewBox="0 0 24 24"><path d="M7.5 5.5h3.4v13H7.5ZM13.1 5.5h3.4v13h-3.4Z"/></svg>
        </button>
        <div class="alb-segments">
          <i v-for="seg in showSegments" :key="seg.key" :class="{ done: seg.i < showIndex, now: seg.i === showIndex, paused: seg.i === showIndex && showPaused }"><b :key="seg.i === showIndex ? showTick : 'x'"></b></i>
        </div>
        <button type="button" class="alb-icon-btn" aria-label="下一张" @click="stepShow(1)"><svg viewBox="0 0 24 24"><path d="m9.5 5.5 6 6.5-6 6.5"/></svg></button>
        <template v-if="album.musicKey">
          <button type="button" class="alb-icon-btn" :class="{ 'alb-music-err': musicError }" :aria-label="musicError ? '背景音乐加载失败，点按重试' : (musicOn ? '暂停背景音乐' : '播放背景音乐')" :title="musicError ? '背景音乐加载失败，点按重试' : ''" @click="toggleMusic">
            <svg v-if="musicOn" viewBox="0 0 24 24"><path d="M9 18V6l10-2v11.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/></svg>
            <svg v-else viewBox="0 0 24 24"><path d="M9 18V6l10-2v11.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/><path d="m4 4 16 16"/></svg>
          </button>
          <input class="alb-music-vol" type="range" min="0" max="1" step="0.05"
            :value="musicVolume" aria-label="背景音乐音量" @input="setMusicVolume" />
        </template>
      </div>
    </div>
    </Teleport>
  </div>
</template>
<script>
// 相册页（2026-12-27，原型 flarepan-xiang-ce-wen-jian-jia-yuan-xing）：
// 封面横幅 + 瀑布流 / 时间线（EXIF 拍摄日期分组，无则文件时间）/
// 沉浸放映（全屏自动推进、交叉淡入、Ken Burns、可暂停退出），
// 单张查看器（左右/键盘/滑动、缩放、EXIF、下载原图、复制链接、
// 设为封面；视频内播放可拖动），普通文件收进「其他文件」区。
// HEIC 等浏览器不支持的格式只占位、可下载，不假装能预览。
import { albumMediaKind, fileExtension } from '/assets/file-type.mjs';
import { uploadAlbumThumbs } from '/assets/main.mjs';

// Render cap per batch: huge albums page in instead of building
// thousands of tiles (and image requests) at once.
const PAGE_SIZE = 24; // first paint: 24 tiles, sentinel续载 (2026-12-27 CDN pass; 48 flooded slow links)
// EXIF date scan cap: beyond this, captions/timeline fall back to
// file time instead of fetching a 256 KB header per photo forever.
const EXIF_SCAN_CAP = 300;

export default {
  name: 'AlbumView',
  props: {
    album: { type: Object, required: true },
    files: { type: Array, default: () => [] },
    folders: { type: Array, default: () => [] },
    albumFolders: { type: Object, default: () => ({}) },
    shareMode: { type: Boolean, default: false },
    canManage: { type: Boolean, default: false },
  },
  emits: ['open-folder', 'open-other', 'download', 'copy-link', 'refresh'],
  data() {
    return {
      view: this.album.defaultView === 'timeline' ? 'timeline' : 'waterfall',
      viewerIndex: -1,
      visibleCount: PAGE_SIZE,
      zoom: 1, panX: 0, panY: 0, panStart: null,
      exifCache: {}, exifDates: {},
      durations: {},
      coverMsg: '',
      touchX: null,
      showOn: false, showIndex: 0, showPaused: false, showTimer: null,
      showLayer: 0, showLayers: [null, null], showTick: 0,
      showSrcs: [null, null], showLoading: false, showError: false,
      bannerFallback: 0,
      slideDir: 0, ratios: {}, exifInfo: null,
      thumbOverrides: {}, backfillDone: 0, backfillTotal: 0,
      viewerOriginal: false,
      musicOn: false, musicVolume: 0.6, musicError: false,
      selectMode: false, selectedKeys: {}, saveHint: false,
      batchSheet: false, saveToast: '',
    };
  },
  computed: {
    folderName() {
      const p = (this.album.path || '').replace(/\/$/, '');
      return p.split('/').pop() || '相册';
    },
    sorted() {
      const list = this.files.slice();
      const sort = this.album.sort || 'date-desc';
      if (sort === 'name') {
        list.sort((a, b) => a.key.localeCompare(b.key, 'zh'));
      } else {
        list.sort((a, b) => (sort === 'date-asc' ? 1 : -1)
          * (new Date(a.uploaded) - new Date(b.uploaded)));
      }
      return list;
    },
    // One pass over the sorted list instead of four filter sweeps
    // (each re-running extension checks) on every recompute.
    partitioned() {
      const media = []; const photos = []; const videos = [];
      const otherFiles = [];
      for (const f of this.sorted) {
        const kind = albumMediaKind(f.key);
        if (kind === 'photo') { media.push(f); photos.push(f); }
        else if (kind === 'video') { media.push(f); videos.push(f); }
        else otherFiles.push(f);
      }
      return { media, photos, videos, otherFiles };
    },
    media() { return this.partitioned.media; },
    photos() { return this.partitioned.photos; },
    videos() { return this.partitioned.videos; },
    otherFiles() { return this.partitioned.otherFiles; },
    visibleMedia() { return this.media.slice(0, this.visibleCount); },
    hasMore() { return this.media.length > this.visibleCount; },
    bannerKey() {
      if (this.album.coverKey) return this.album.coverKey;
      const p = this.photos.find((f) => !this.isHeic(f));
      return p ? p.key : '';
    },
    bannerChain() {
      const f = this.media.find((m) => m.key === this.bannerKey);
      if (!f) return this.bannerKey ? [this.rawUrl(this.bannerKey)] : [];
      const info = this.thumbInfo(f);
      const urls = [];
      if (info && info.m) urls.push(info.m);
      if (info && info.t) urls.push(info.t);
      urls.push(this.rawUrl(f.key));
      return [...new Set(urls)];
    },
    bannerSrc() {
      return this.bannerChain[
        Math.min(this.bannerFallback, this.bannerChain.length - 1)] || '';
    },
    viewerUrl() {
      if (!this.current) return '';
      if (this.viewerOriginal || this.zoom > 1.2) {
        return this.rawUrl(this.current.key);
      }
      return this.medUrl(this.current);
    },
    current() {
      return this.viewerIndex >= 0 ? this.media[this.viewerIndex] : null;
    },
    selectedCount() {
      return Object.keys(this.selectedKeys).filter((k) => this.selectedKeys[k]).length;
    },
    canDownload() {
      // 分享访客受「访客下载」开关控制；登录账号不受影响。
      return !this.shareMode || this.album.guestDownload !== false;
    },
    sortLabel() {
      return { 'date-desc': '拍摄时间 · 新到旧',
        'date-asc': '拍摄时间 · 旧到新', name: '文件名' }[this.album.sort]
        || '拍摄时间 · 新到旧';
    },
    dateRange() {
      const ds = this.media.map((f) => this.exifDateOf(f)
        || (f.uploaded ? new Date(f.uploaded) : null)).filter(Boolean)
        .sort((a, b) => a - b);
      if (!ds.length) return '';
      const fmt = (d) => d.getFullYear() + '年' + (d.getMonth() + 1) + '月';
      const a = fmt(ds[0]); const b = fmt(ds[ds.length - 1]);
      return a === b ? a : a + ' — ' + b;
    },
    exifDateText() {
      if (this.exifInfo && this.exifInfo.date) {
        return this.formatDate(this.exifInfo.date);
      }
      return this.current ? this.formatDate(this.current.uploaded) : '';
    },
    exifDeviceText() {
      const i = this.exifInfo;
      if (i && (i.make || i.model)) {
        return [i.make, i.model].filter(Boolean).join(' ');
      }
      if (i && (i.exposure || i.fnumber || i.iso || i.focal)) {
        return [i.exposure, i.fnumber ? 'f/' + i.fnumber : '',
          i.iso ? 'ISO ' + i.iso : '', i.focal ? i.focal + 'mm' : '']
          .filter(Boolean).join(' · ');
      }
      return '—';
    },
    exifPlaceText() {
      const i = this.exifInfo;
      return i && i.gps ? i.gps : '';
    },
    timelineGroups() {
      const groups = {};
      for (const f of this.visibleMedia) {
        const d = this.exifDateOf(f)
          || (f.uploaded ? new Date(f.uploaded) : null);
        const label = d
          ? d.getFullYear() + '年' + (d.getMonth() + 1) + '月'
          : '未知日期';
        (groups[label] = groups[label] || []).push(f);
      }
      return Object.keys(groups)
        .sort((a, b) => b.localeCompare(a, 'zh', { numeric: true }))
        .map((label) => ({ label, items: groups[label] }));
    },
    showList() {
      return this.media.filter((f) => this.isVideo(f) || !this.isHeic(f));
    },
    slideClass() {
      return this.slideDir > 0 ? 'slide-l'
        : this.slideDir < 0 ? 'slide-r' : '';
    },
    showCurrent() {
      return this.showList[this.showIndex] || null;
    },
    // Segment bar window: at most 60 segments around the current
    // slide, so a thousand-photo show does not build a thousand nodes.
    showSegments() {
      const n = this.showList.length;
      if (n <= 60) {
        return this.showList.map((f, i) => ({ key: f.key, i }));
      }
      const start = Math.min(Math.max(0, this.showIndex - 29), n - 60);
      return this.showList.slice(start, start + 60)
        .map((f, k) => ({ key: f.key, i: start + k }));
    },
  },
  watch: {
    album() {
      this.view = this.album.defaultView === 'timeline'
        ? 'timeline' : 'waterfall';
      this.viewerIndex = -1;
      this.visibleCount = PAGE_SIZE;
      this.stopShow();
      this.maybeAutoShow();
      this.scheduleBackfill();
      this.$nextTick(() => this.observeSentinel());
    },
    files() { this.visibleCount = PAGE_SIZE; },
  },
  mounted() {
    this.maybeAutoShow();
    this.scheduleBackfill();
    this.$nextTick(() => this.observeSentinel());
    this._onKey = (e) => {
      if (this.showOn) {
        if (e.key === 'Escape') this.stopShow();
        else if (e.key === ' ') { e.preventDefault(); this.toggleShowPause(); }
        else if (e.key === 'ArrowRight') this.stepShow(1);
        else if (e.key === 'ArrowLeft') this.stepShow(-1);
        return;
      }
      if (this.viewerIndex < 0) return;
      if (e.key === 'ArrowLeft') this.step(-1);
      else if (e.key === 'ArrowRight') this.step(1);
      else if (e.key === 'Escape') this.closeViewer();
    };
    window.addEventListener('keydown', this._onKey);
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this._onKey);
    this.stopShow();
    if (this._showAudio) { this._showAudio.remove(); this._showAudio = null; }
    this._backfillStop = true;
    if (this._sentinelObserver) this._sentinelObserver.disconnect();
  },
  methods: {
    extOf(key) { return fileExtension(key); },
    onBannerError() {
      if (this.bannerFallback < this.bannerChain.length - 1) {
        this.bannerFallback++;
      }
    },
    isPhoto(f) { return albumMediaKind(f.key) === 'photo'; },
    isVideo(f) { return albumMediaKind(f.key) === 'video'; },
    showMore() { this.visibleCount += PAGE_SIZE; },
    isHeic(f) { return ['heic', 'heif', 'tif', 'tiff'].includes(this.extOf(f.key)); },
    baseName(key) { return String(key || '').split('/').pop(); },
    rawUrl(key) {
      return '/raw/' + String(key).split('/').map(encodeURIComponent).join('/');
    },
    thumbInfo(f) {
      return this.thumbOverrides[f.key]
        || (f && f.albumThumb) || null;
    },
    thumbUrl(f) {
      const info = this.thumbInfo(f);
      if (info && info.t) return info.t;
      if (f.customMetadata && f.customMetadata.thumbnail) {
        return '/raw/_$flaredrive$/thumbnails/'
          + f.customMetadata.thumbnail + '.png';
      }
      return this.rawUrl(f.key);
    },
    medUrl(f) {
      const info = this.thumbInfo(f);
      if (info && info.m) return info.m;
      if (info && info.t) return info.t;
      return this.rawUrl(f.key);
    },
    posterUrl(f) {
      const info = this.thumbInfo(f);
      return info && info.t ? info.t : '';
    },
    exifDateOf(f) {
      if (this.exifDates[f.key]) return this.exifDates[f.key];
      const info = this.thumbInfo(f);
      return info && info.exif ? new Date(info.exif) : null;
    },
    tileW(f) {
      const info = this.thumbInfo(f);
      return info && info.w ? info.w : undefined;
    },
    tileH(f) {
      const info = this.thumbInfo(f);
      return info && info.h ? info.h : undefined;
    },
    scheduleBackfill() {
      if (!this.canManage || this.shareMode || this._backfillRunning) {
        return;
      }
      const missing = this.media.filter((f) => !this.isHeic(f)
        && !(f.albumThumb && (f.albumThumb.t || f.albumThumb.m))
        && !this.thumbOverrides[f.key]
        && (f.size || 0) <= 60 * 1024 * 1024);
      if (!missing.length) return;
      const run = () => this.runBackfill(missing);
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(run, { timeout: 5000 });
      } else {
        setTimeout(run, 2000);
      }
    },
    async runBackfill(missing) {
      if (this._backfillRunning) return;
      this._backfillRunning = true;
      this._backfillStop = false;
      this.backfillTotal = missing.length;
      this.backfillDone = 0;
      let i = 0;
      const worker = async () => {
        while (i < missing.length && !this._backfillStop) {
          const f = missing[i++];
          try {
            const res = await fetch(this.rawUrl(f.key));
            if (res.ok) {
              const blob = await res.blob();
              const out = await uploadAlbumThumbs(
                f.key, f.size, blob, this.baseName(f.key));
              if (out && (out.thumb || out.med)) {
                this.thumbOverrides[f.key] = {
                  t: out.thumb, m: out.med,
                };
              }
            }
          } catch (e) { /* next visit retries */ }
          this.backfillDone += 1;
        }
      };
      try {
        await Promise.all([worker(), worker()]);
      } finally {
        this._backfillRunning = false;
        setTimeout(() => { this.backfillTotal = 0; }, 4000);
      }
    },
    formatSize(n) {
      if (!n) return '0 B';
      const u = ['B', 'KB', 'MB', 'GB'];
      let i = 0;
      while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
      return n.toFixed(i ? 1 : 0) + ' ' + u[i];
    },
    formatDate(v) {
      if (!v) return '';
      const d = new Date(v);
      return isNaN(d) ? '' : d.toLocaleString('zh-CN', { hour12: false });
    },
    capDate(f) {
      const d = this.exifDateOf(f)
        || (f.uploaded ? new Date(f.uploaded) : null);
      if (!d || isNaN(d)) return '';
      return d.getFullYear() + '年' + (d.getMonth() + 1) + '月'
        + d.getDate() + '日';
    },
    scrollToGroup(gi) {
      const el = document.getElementById('alb-tl-' + gi);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    onTileLoad(f, e) {
      const img = e.target;
      if (img.naturalWidth && img.naturalHeight) {
        // Direct reactive assignment; spreading the whole map per
        // image made large albums O(n^2) in copies and re-renders.
        this.ratios[f.key] = img.naturalWidth / img.naturalHeight;
      }
    },
    onVideoMeta(f, e) {
      const v = e.target;
      if (v.videoWidth && v.videoHeight) {
        this.ratios[f.key] = v.videoWidth / v.videoHeight;
      }
      // Duration comes from the tile/viewer element itself; the old
      // loadDurations() spun up a second metadata request per video.
      const s = Math.round(v.duration || 0);
      if (s > 0 && !this.durations[f.key]) {
        this.durations[f.key] = Math.floor(s / 60) + ':'
          + String(s % 60).padStart(2, '0');
      }
    },
    maybeAutoShow() {
      // 原型：默认视图为沉浸放映时，进相册即开始放映（无手势时
      // 全屏请求会被浏览器拒绝，覆盖层放映照常进行）。
      if (!this.shareMode && this.album.defaultView === 'slideshow') {
        this.$nextTick(() => this.startShow());
      }
    },
    setView(v) {
      this.view = v;
      if (v === 'timeline') this.scheduleExifScan();
      this.$nextTick(() => this.observeSentinel());
    },
    scheduleExifScan() {
      const run = () => this.loadExifDates();
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(run, { timeout: 3000 });
      } else {
        setTimeout(run, 800);
      }
    },
    observeSentinel() {
      if (this._sentinelObserver) this._sentinelObserver.disconnect();
      const el = this.$refs.moreSentinel;
      if (!el || typeof IntersectionObserver !== 'function') return;
      this._sentinelObserver = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting) && this.hasMore) {
          this.showMore();
          this.$nextTick(() => this.observeSentinel());
        }
      }, { rootMargin: '1200px' });
      this._sentinelObserver.observe(el);
    },
    isWechat() { return /MicroMessenger/i.test(navigator.userAgent || ''); },
    tileClick(f) {
      if (!this.selectMode) { this.openViewer(f); return; }
      this.selectedKeys = { ...this.selectedKeys,
        [f.key]: !this.selectedKeys[f.key] };
    },
    toggleSelectMode() {
      this.selectMode = !this.selectMode;
      if (!this.selectMode) this.selectedKeys = {};
    },
    showSaveToast(text) {
      this.saveToast = text;
      clearTimeout(this._saveToastTimer);
      this._saveToastTimer = setTimeout(() => { this.saveToast = ''; }, 2600);
    },
    saveCurrent() {
      if (!this.current) return;
      if (this.isWechat() && this.isPhoto(this.current) && !this.isHeic(this.current)) {
        this.viewerOriginal = true;
        this.saveHint = true;
        return;
      }
      this.$emit('download', this.current,
        { skipWechatGuide: true, quiet: true });
      this.coverMsg = '已开始保存原图';
    },
    saveSelected() {
      const list = this.media.filter((f) => this.selectedKeys[f.key]);
      if (!list.length) return;
      if (this.isWechat()) { this.batchSheet = true; return; }
      list.forEach((f, i) => {
        setTimeout(() => this.$emit('download', f,
          { skipWechatGuide: true, quiet: true }), i * 400);
      });
      this.showSaveToast('已开始保存 ' + list.length + ' 张');
      this.toggleSelectMode();
    },
    startBatchSave() {
      const first = this.media.find((f) => this.selectedKeys[f.key]);
      this.batchSheet = false;
      if (!first) return;
      this.openViewer(first);
      if (this.isPhoto(first) && !this.isHeic(first)) {
        this.viewerOriginal = true;
        this.saveHint = true;
      }
    },
    openViewer(f) {
      this.viewerIndex = this.media.findIndex((m) => m.key === f.key);
      this.zoom = 1; this.panX = 0; this.panY = 0;
      this.viewerOriginal = false;
      this.slideDir = 0; this.coverMsg = '';
      document.body.style.overflow = 'hidden';
      this.loadExif(this.current);
      this.preloadAdjacent();
    },
    preloadAdjacent() {
      // 预载相邻（原型），去重后每张只预载一次。
      if (!this._preloaded) this._preloaded = new Set();
      [this.viewerIndex - 1, this.viewerIndex + 1].forEach((i) => {
        const n = this.media[(i + this.media.length) % this.media.length];
        if (n && this.isPhoto(n) && !this.isHeic(n)
            && !this._preloaded.has(n.key)) {
          this._preloaded.add(n.key);
          const im = new Image(); im.src = this.medUrl(n);
        }
      });
    },
    closeViewer() { this.viewerIndex = -1; this.saveHint = false; document.body.style.overflow = ''; },
    step(d) {
      if (!this.media.length) return;
      this.viewerIndex = (this.viewerIndex + d + this.media.length)
        % this.media.length;
      this.zoom = 1; this.panX = 0; this.panY = 0;
      this.viewerOriginal = false;
      this.slideDir = d;
      this.coverMsg = '';
      this.loadExif(this.current);
      this.preloadAdjacent();
    },
    onTouchStart(e) {
      this.touchX = e.touches && e.touches[0]
        ? e.touches[0].clientX : null;
    },
    onTouchEnd(e) {
      if (this.touchX === null || this.zoom > 1) return;
      const x = e.changedTouches && e.changedTouches[0]
        ? e.changedTouches[0].clientX : null;
      if (x === null) return;
      const dx = x - this.touchX;
      if (Math.abs(dx) > 52) this.step(dx < 0 ? 1 : -1);
      this.touchX = null;
    },
    onWheel(e) {
      if (!this.current || !this.isPhoto(this.current)) return;
      this.zoom = Math.min(4, Math.max(1,
        +(this.zoom + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2)));
    },
    onPanStart(e) {
      if (this.zoom <= 1) return;
      this.panStart = { x: e.clientX - this.panX, y: e.clientY - this.panY };
    },
    onPanMove(e) {
      if (!this.panStart) return;
      this.panX = e.clientX - this.panStart.x;
      this.panY = e.clientY - this.panStart.y;
    },
    onPanEnd() { this.panStart = null; },
    async setCover(f) {
      this.coverMsg = '正在设为封面…';
      try {
        const res = await fetch('/api/admin/albums', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: this.album.path,
            title: this.album.title || '',
            subtitle: this.album.subtitle || '',
            coverKey: f.key,
            defaultView: this.album.defaultView,
            guestDownload: this.album.guestDownload,
            musicKey: this.album.musicKey || '',
            sort: this.album.sort,
            enabled: true,
          }),
        });
        if (!res.ok) throw new Error('http_' + res.status);
        this.coverMsg = '已设为相册封面';
        this.$emit('refresh');
      } catch (e) {
        this.coverMsg = '设封面失败，请确认已用管理员账号登录';
      }
    },
    async loadExif(f) {
      if (!f) { this.exifInfo = null; return; }
      if (f.key in this.exifCache) {
        this.exifInfo = this.exifCache[f.key];
        return;
      }
      this.exifInfo = null;
      let info = null;
      try { info = await this.fetchExif(f); } catch (e) { info = null; }
      this.exifCache[f.key] = info;
      if (info && info.date) this.exifDates[f.key] = info.date;
      if (this.current && this.current.key === f.key) {
        this.exifInfo = info;
      }
    },
    async loadExifDates() {
      // Guard against overlapping scans (mount + view switch +
      // album change used to race and refetch the same headers).
      if (this._exifScanning) return;
      const queue = this.photos
        .filter((f) => !this.exifDateOf(f) && !this.isHeic(f))
        .slice(0, EXIF_SCAN_CAP);
      if (!queue.length) return;
      this._exifScanning = true;
      let i = 0;
      const worker = async () => {
        while (i < queue.length) {
          const f = queue[i++];
          try {
            const info = await this.fetchExif(f);
            if (info && info.date) this.exifDates[f.key] = info.date;
          } catch (e) { /* 无 EXIF 就按文件时间分组 */ }
        }
      };
      try {
        await Promise.all([worker(), worker()]);
      } finally {
        this._exifScanning = false;
      }
    },
    // 只读文件头 256KB 解析 JPEG EXIF（APP1/TIFF），不下载整图。
    async fetchExif(f) {
      if (!/\.jpe?g$/i.test(f.key)) return null;
      const res = await fetch(this.rawUrl(f.key), {
        headers: { Range: 'bytes=0-262143' },
      });
      if (!res.ok && res.status !== 206) return null;
      const buf = await res.arrayBuffer();
      return parseExif(buf);
    },
    // Slideshow loading (2026-12-28 fix): a slide only crossfades
    // in after its image actually loaded; the 3.6s timer arms after
    // the flip, never before. Source chain is med -> thumb ->
    // original with per-source timeout, so a missing/slow 1920w
    // tier falls back instead of black-screening.
    showChain(f) {
      const info = this.thumbInfo(f);
      const urls = [];
      if (info && info.m) urls.push(info.m);
      if (info && info.t) urls.push(info.t);
      urls.push(this.rawUrl(f.key));
      return [...new Set(urls)];
    },
    loadShowImage(f) {
      if (!this._showCache) this._showCache = new Map();
      if (this._showCache.has(f.key)) return this._showCache.get(f.key);
      const chain = this.showChain(f);
      const attempt = (i) => new Promise((resolve, reject) => {
        if (i >= chain.length) { reject(new Error('all_failed')); return; }
        const im = new Image();
        const timer = setTimeout(() => {
          im.src = '';
          attempt(i + 1).then(resolve, reject);
        }, i === chain.length - 1 ? 30000 : 9000);
        im.onload = () => { clearTimeout(timer); resolve(chain[i]); };
        im.onerror = () => {
          clearTimeout(timer);
          attempt(i + 1).then(resolve, reject);
        };
        im.src = chain[i];
      });
      const promise = attempt(0);
      this._showCache.set(f.key, promise);
      promise.catch(() => this._showCache.delete(f.key));
      return promise;
    },
    preloadShowAhead() {
      for (const ahead of [1, 2]) {
        const upcoming = this.showList[
          (this.showIndex + ahead) % this.showList.length];
        if (upcoming && this.isPhoto(upcoming) && !this.isHeic(upcoming)) {
          this.loadShowImage(upcoming).catch(() => {});
        }
      }
    },
    async presentShow(index) {
      const seq = (this._showSeq = (this._showSeq || 0) + 1);
      const f = this.showList[index];
      if (!f) return;
      this.showLoading = true;
      this.showError = false;
      clearTimeout(this.showTimer);
      let src = null;
      if (this.isPhoto(f)) {
        try {
          src = await this.loadShowImage(f);
        } catch (e) {
          if (seq !== this._showSeq || !this.showOn) return;
          this.showLoading = false;
          this.showError = true;
          this.showIndex = index;
          return;
        }
      }
      if (seq !== this._showSeq || !this.showOn) return;
      const next = this.showLayers[this.showLayer] ? 1 - this.showLayer : 0;
      const layers = this.showLayers.slice();
      const srcs = this.showSrcs.slice();
      layers[next] = f;
      srcs[next] = src;
      this.showLayers = layers;
      this.showSrcs = srcs;
      this.showLayer = next;
      this.showIndex = index;
      this.showLoading = this.isVideo(f);
      this.showTick++;
      this.preloadShowAhead();
      this.armShowTimer();
    },
    startMusic() {
      // Created and played synchronously inside the click handler
      // that opened the slideshow, so iOS Safari's user-gesture
      // requirement for audio is satisfied. The element lives in
      // the DOM (hidden): detached Audio elements are unreliable
      // on iOS Safari. A failed element is recreated on retry
      // instead of replaying a dead one, and failures surface on
      // the music button instead of staying silently mute
      // (2026-12-28 field report).
      if (!this.album.musicKey) return;
      if (this._showAudio
          && this._showAudioKey !== this.album.musicKey) {
        this._showAudio.pause();
        this._showAudio.remove();
        this._showAudio = null;
      }
      if (!this._showAudio) {
        const audio = document.createElement('audio');
        audio.className = 'alb-show-audio';
        audio.src = this.rawUrl(this.album.musicKey);
        audio.loop = true;
        audio.preload = 'auto';
        audio.setAttribute('playsinline', '');
        audio.addEventListener('play', () => {
          this.musicOn = true; this.musicError = false;
        });
        audio.addEventListener('pause', () => {
          this.musicOn = false;
        });
        audio.addEventListener('error', () => {
          this.musicOn = false; this.musicError = true;
        });
        document.body.appendChild(audio);
        this._showAudio = audio;
        this._showAudioKey = this.album.musicKey;
      }
      this._showAudio.muted = false;
      this._showAudio.volume = this.musicVolume;
      const played = this._showAudio.play();
      if (played && played.catch) played.catch((err) => {
        this.musicOn = false;
        // Autoplay-policy refusal (slideshow auto-started without
        // a gesture) is not a load failure: the first tap inside
        // the slideshow retries via onShowTap.
        if (!err || err.name !== 'NotAllowedError') {
          this.musicError = true;
        }
      });
    },
    onShowTap() {
      if (this.showOn && this.album.musicKey && !this.musicOn
          && !this.musicError) {
        this.startMusic();
      }
    },
    toggleMusic() {
      if (!this.album.musicKey) return;
      if (this.musicError && this._showAudio) {
        this._showAudio.remove();
        this._showAudio = null;
        this.musicError = false;
      }
      if (this._showAudio && !this._showAudio.paused) {
        this._showAudio.pause();
      } else {
        this.startMusic();
      }
    },
    setMusicVolume(e) {
      this.musicVolume = Number(e.target.value);
      if (this._showAudio) this._showAudio.volume = this.musicVolume;
    },
    startShow() {
      if (!this.showList.length) return;
      this.startMusic();
      this.showOn = true;
      document.body.style.overflow = 'hidden';
      this.showIndex = 0;
      this.showPaused = false;
      this.showLayer = 0;
      this.showLayers = [null, null];
      this.showSrcs = [null, null];
      this.$nextTick(() => {
        const box = this.$refs.showBox;
        if (box && box.requestFullscreen) {
          box.requestFullscreen().catch(() => {});
        }
      });
      this.presentShow(0);
    },
    armShowTimer() {
      clearTimeout(this.showTimer);
      if (!this.showOn || this.showPaused || this.showError) return;
      this.showTimer = setTimeout(() => this.stepShow(1), 3600);
    },
    stepShow(d) {
      if (!this.showList.length) return;
      const index = (this.showIndex + d + this.showList.length)
        % this.showList.length;
      this.presentShow(index);
    },
    retryShow() {
      const f = this.showList[this.showIndex];
      if (f && this._showCache) this._showCache.delete(f.key);
      this.presentShow(this.showIndex);
    },
    onShowReady(layer) {
      if (layer === this.showLayer) this.showLoading = false;
    },
    onShowVideoError(layer) {
      // Video failed: fall back to its poster image, keep showing.
      const f = this.showLayers[layer];
      if (!f) return;
      const srcs = this.showSrcs.slice();
      srcs[layer] = this.posterUrl(f) || this.rawUrl(f.key);
      this.showSrcs = srcs;
      if (layer === this.showLayer) this.showLoading = false;
    },
    onShowImgError(layer) {
      const f = this.showLayers[layer];
      if (!f) return;
      const chain = this.showChain(f);
      const at = chain.indexOf(this.showSrcs[layer]);
      const srcs = this.showSrcs.slice();
      if (at >= 0 && at + 1 < chain.length) {
        srcs[layer] = chain[at + 1];
        this.showSrcs = srcs;
      } else if (layer === this.showLayer) {
        this.showLoading = false;
        this.showError = true;
        clearTimeout(this.showTimer);
      }
    },
    toggleShowPause() {
      this.showPaused = !this.showPaused;
      this.armShowTimer();
    },
    stopShow() {
      if (this._showAudio) this._showAudio.pause();
      this.showOn = false;
      this._showSeq = (this._showSeq || 0) + 1;
      this.showLoading = false;
      this.showError = false;
      // Release slide layers so decoded images/videos are freed.
      this.showLayers = [null, null];
      this.showSrcs = [null, null];
      if (this.viewerIndex < 0) document.body.style.overflow = '';
      clearTimeout(this.showTimer);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    },
  },
};

function parseExif(buf) {
  const v = new DataView(buf);
  if (buf.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 <= buf.byteLength) {
    const marker = v.getUint16(off);
    const len = v.getUint16(off + 2);
    if (marker === 0xffe1 && len > 8
        && v.getUint32(off + 4) === 0x45786966) {
      return parseTiff(v, off + 10);
    }
    if ((marker & 0xff00) !== 0xff00 || len < 2) break;
    off += 2 + len;
  }
  return null;
}

function parseTiff(v, base) {
  const little = v.getUint16(base) === 0x4949;
  const u16 = (o) => v.getUint16(base + o, little);
  const u32 = (o) => v.getUint32(base + o, little);
  const out = {};
  const readValue = (entry) => {
    const type = u16(entry + 2);
    const count = u32(entry + 4);
    const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
    const total = (sizes[type] || 1) * count;
    const at = total <= 4 ? base + entry + 8 : base + u32(entry + 8);
    if (type === 2) {
      let s = '';
      for (let i = 0; i < count - 1 && at + i < v.byteLength; i++) {
        s += String.fromCharCode(v.getUint8(at + i));
      }
      return s.trim();
    }
    if (type === 3) return v.getUint16(at, little);
    if (type === 4 || type === 9) return v.getUint32(at, little);
    if (type === 5 || type === 10) {
      const num = v.getUint32(at, little);
      const den = v.getUint32(at + 4, little);
      return den ? num / den : 0;
    }
    return null;
  };
  const scan = (ifdOff, isExif) => {
    if (!ifdOff || base + ifdOff + 2 > v.byteLength) return;
    const n = u16(ifdOff);
    for (let i = 0; i < n; i++) {
      const entry = ifdOff + 2 + i * 12;
      if (base + entry + 12 > v.byteLength) break;
      const tag = u16(entry);
      const val = readValue(entry);
      if (tag === 0x8769 && !isExif) scan(val, true);
      else if (tag === 0x8825 && !isExif) scanGps(val);
      else if (tag === 0x010f) out.make = val;
      else if (tag === 0x0110) out.model = val;
      else if (tag === 0x9003 || (tag === 0x0132 && !out.date)) {
        const m = String(val).match(
          /(\d{4}):(\d{2}):(\d{2})[ ](\d{2}):(\d{2}):(\d{2})/);
        if (m) {
          out.date = new Date(+m[1], +m[2] - 1, +m[3],
            +m[4], +m[5], +m[6]);
        }
      } else if (tag === 0x829a && val) {
        out.exposure = val >= 1 ? val + 's'
          : '1/' + Math.round(1 / val) + 's';
      } else if (tag === 0x829d && val) out.fnumber = (+val).toFixed(1);
      else if (tag === 0x8827) out.iso = val;
      else if (tag === 0x920a && val) out.focal = Math.round(val);
      else if (tag === 0xa002) out.width = val;
      else if (tag === 0xa003) out.height = val;
    }
  };
  const scanGps = (ifdOff) => {
    if (!ifdOff || base + ifdOff + 2 > v.byteLength) return;
    const n = u16(ifdOff);
    const gps = {};
    for (let i = 0; i < n; i++) {
      const entry = ifdOff + 2 + i * 12;
      if (base + entry + 12 > v.byteLength) break;
      const tag = u16(entry);
      if (tag === 1 || tag === 3) gps[tag] = readValue(entry);
      if (tag === 2 || tag === 4) {
        const at = base + u32(entry + 8);
        const parts = [0, 1, 2].map((k) => {
          const num = v.getUint32(at + k * 8, little);
          const den = v.getUint32(at + k * 8 + 4, little);
          return den ? num / den : 0;
        });
        gps[tag] = parts[0] + parts[1] / 60 + parts[2] / 3600;
      }
    }
    if (gps[2] != null && gps[4] != null) {
      const lat = (gps[1] === 'S' ? -gps[2] : gps[2]).toFixed(4);
      const lon = (gps[3] === 'W' ? -gps[4] : gps[4]).toFixed(4);
      out.gps = lat + ', ' + lon;
    }
  };
  scan(u32(4), false);
  return out;
}
</script>
<style>
/* 相册样式按原型 flarepan-xiang-ce-wen-jian-jia-yuan-xing 数值移植
   （hero 300px/26 圆角、masonry 4 列 14 间距、tile 16 圆角、
   seg 胶囊、时间线锚点、查看器底栏、放映分段进度），容器宽度
   服从 FlarePan 面板。双皮肤：原版青绿、星舰深空青紫；白字徽章
   用深色档保 WCAG AA。 */
.alb, .alb-viewer, .alb-show {
  text-align: left;
  --alb-accent: #26747e;
  --alb-on-accent: #fff;
  --alb-accent-soft: rgba(57, 144, 155, 0.13);
  --alb-ink: #16303a;
  --alb-ink2: #4c6670;
  --alb-ink3: #5f7a84;
  --alb-glass: rgba(255, 255, 255, 0.62);
  --alb-glass-strong: rgba(255, 255, 255, 0.85);
  --alb-line: rgba(22, 48, 58, 0.14);
  --alb-shadow: 0 18px 44px -18px rgba(28, 78, 88, 0.35);
  --alb-shadow-sm: 0 8px 24px -12px rgba(28, 78, 88, 0.32);
  --alb-viewer-bg: rgba(10, 26, 31, 0.96);
  color: var(--alb-ink);
}
.alb { animation: alb-view-in 0.45s cubic-bezier(0.22, 0.9, 0.3, 1) both; }
html[data-skin="starship"] .alb, html[data-skin="starship"] .alb-viewer, html[data-skin="starship"] .alb-show {
  --alb-accent: #00e5ff;
  --alb-on-accent: #03222b;
  --alb-accent-soft: rgba(0, 229, 255, 0.12);
  --alb-ink: #e8f6ff;
  --alb-ink2: #a9c3d8;
  --alb-ink3: #8ba6bd;
  --alb-glass: rgba(16, 26, 48, 0.55);
  --alb-glass-strong: rgba(18, 30, 56, 0.82);
  --alb-line: rgba(140, 200, 255, 0.18);
  --alb-shadow: 0 18px 48px -16px rgba(0, 0, 0, 0.75), 0 0 42px -18px rgba(124, 58, 237, 0.55);
  --alb-shadow-sm: 0 10px 28px -14px rgba(0, 0, 0, 0.8), 0 0 26px -14px rgba(0, 229, 255, 0.45);
  --alb-viewer-bg: rgba(2, 5, 12, 0.97);
}
@keyframes alb-view-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes alb-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
.alb svg, .alb-viewer svg, .alb-show svg { width: 18px; height: 18px; flex: none; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.alb-spacer { flex: 1; }
.alb-viewer, .alb-show { font-family: "ZhuZiAWan", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }

/* hero */
.alb-hero { position: relative; border-radius: 26px; overflow: hidden; box-shadow: var(--alb-shadow); border: 1px solid var(--alb-line); min-height: 300px; display: flex; align-items: flex-end; background: #123; margin: 4px 0 0; }
.alb-hero-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.alb-hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(4,18,22,0.05) 30%, rgba(4,18,22,0.72) 100%); }
.alb-hero-crumb { color: rgba(255,255,255,0.85); margin-bottom: 6px; }
.alb-hero-text { position: relative; z-index: 1; padding: clamp(20px, 4vw, 38px); color: #fff; width: 100%; }
.alb-hero-text h1 { font-size: clamp(30px, 5vw, 46px); line-height: 1.2; margin: 0; font-weight: 700; text-shadow: 0 2px 24px rgba(0,0,0,0.35); }
.alb-hero-sub { color: rgba(255,255,255,0.88); margin: 6px 0 0; font-size: 15px; }
.alb-hero-meta { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 15px; }
.alb-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: rgba(255,255,255,0.92); padding: 4px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.28); background: rgba(8,24,29,0.42); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
.alb-chip svg { width: 13px; height: 13px; color: #fff; }
.alb-chip b { color: #fff; font-weight: 700; }

/* toolbar seg */
.alb-toolbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 22px 0 18px; }
.alb-seg { display: flex; gap: 4px; padding: 4px; border: 1px solid var(--alb-line); border-radius: 999px; background: var(--alb-glass-strong); box-shadow: var(--alb-shadow-sm); }
.alb-seg button { padding: 7px 15px; border-radius: 999px; font-size: 13.5px; color: var(--alb-ink2); display: inline-flex; align-items: center; gap: 7px; transition: all 0.22s ease; white-space: nowrap; background: none; border: 0; cursor: pointer; min-height: 36px; }
.alb-seg button svg { width: 15px; height: 15px; }
.alb-seg button.on { background: var(--alb-accent); color: var(--alb-on-accent); }
.alb-sort-note { font-size: 13px; color: var(--alb-ink3); display: inline-flex; gap: 7px; align-items: center; }
.alb-sort-note svg { width: 15px; height: 15px; }

/* share head */
.alb-share-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin-bottom: 20px; }
.alb-crumb { font-size: 13px; color: var(--alb-ink3); margin-bottom: 4px; }
.alb-share-title { font-size: clamp(26px, 4vw, 36px); line-height: 1.2; margin: 0; font-weight: 700; }
.alb-share-sub { color: var(--alb-ink2); margin: 6px 0 0; font-size: 15px; }
.alb-share-badges { display: flex; gap: 9px; flex-wrap: wrap; align-items: center; }
.alb-badge-ghost { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; padding: 4px 11px; border-radius: 999px; background: var(--alb-accent-soft); color: var(--alb-accent); box-shadow: inset 0 0 0 1px var(--alb-line); }
.alb-meta-line { font-size: 13px; color: var(--alb-ink3); display: flex; gap: 14px; flex-wrap: wrap; margin-bottom: 18px; }
.alb-meta-line b { color: var(--alb-ink2); font-weight: 600; }

/* masonry / tiles */
.alb-masonry { columns: 4; column-gap: 14px; }
.alb-tile { position: relative; width: 100%; margin: 0 0 14px; border-radius: 16px; overflow: hidden; padding: 0; border: 1px solid var(--alb-line); break-inside: avoid; box-shadow: var(--alb-shadow-sm); background: var(--alb-glass); cursor: pointer; display: block; animation: alb-rise 0.65s cubic-bezier(0.22,0.9,0.3,1) both; animation-delay: calc(var(--i, 0) * 38ms); }
.alb-tile > img, .alb-tile > video { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.7s cubic-bezier(0.22,0.9,0.3,1); }
.alb-tile:hover > img, .alb-tile:hover > video { transform: scale(1.055); }
.alb-shade { position: absolute; inset: 0; background: linear-gradient(180deg, transparent 52%, rgba(4,18,22,0.66)); opacity: 0; transition: opacity 0.3s ease; pointer-events: none; }
.alb-tile:hover .alb-shade, .alb-tile:focus-visible .alb-shade { opacity: 1; }
.alb-cap { position: absolute; left: 13px; right: 13px; bottom: 11px; color: #fff; text-align: left; opacity: 0; transform: translateY(6px); transition: all 0.3s ease; pointer-events: none; }
.alb-tile:hover .alb-cap, .alb-tile:focus-visible .alb-cap { opacity: 1; transform: none; }
.alb-cap-t { display: block; font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.alb-cap-d { font-size: 12px; color: rgba(255,255,255,0.82); }
.alb-dur { position: absolute; right: 10px; bottom: 10px; display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: #fff; background: rgba(4,16,20,0.62); padding: 3px 9px; border-radius: 999px; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); transition: opacity 0.25s; }
.alb-dur svg { width: 11px; height: 11px; fill: #fff; stroke: none; }
.alb-tile:hover .alb-dur { opacity: 0; }
.alb-play-orb { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%) scale(0.85); width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; background: rgba(6,22,27,0.5); border: 1px solid rgba(255,255,255,0.55); color: #fff; opacity: 0; transition: all 0.3s ease; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); pointer-events: none; }
.alb-play-orb svg { width: 20px; height: 20px; fill: #fff; stroke: none; margin-left: 3px; }
.alb-tile:hover .alb-play-orb { opacity: 1; transform: translate(-50%,-50%) scale(1); }
.alb-cover-flag { position: absolute; top: 10px; left: 10px; z-index: 1; display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 700; color: var(--alb-on-accent); background: var(--alb-accent); padding: 3px 9px; border-radius: 999px; }
.alb-cover-flag svg { width: 11px; height: 11px; }
.alb-placeholder { min-height: 150px; display: flex; flex-direction: column; gap: 6px; align-items: center; justify-content: center; color: var(--alb-ink2); background: repeating-linear-gradient(45deg, var(--alb-accent-soft) 0 14px, transparent 14px 28px); padding: 18px; text-align: center; }
.alb-placeholder > span { font-size: 22px; font-weight: 700; letter-spacing: 1px; }
.alb-placeholder small { font-size: 12px; }
.alb-placeholder-lg { min-height: 240px; min-width: min(70vw, 420px); border-radius: 16px; color: rgba(255,255,255,0.85); }
.alb-empty { padding: 36px 0; text-align: center; color: var(--alb-ink3); }
.alb-more { padding: 18px 0 6px; text-align: center; }
.alb-more button { padding: 9px 22px; border-radius: 999px; border: 1px solid var(--alb-line); background: var(--alb-glass-strong); color: var(--alb-ink2); font-size: 13.5px; cursor: pointer; min-height: 40px; }
.alb-more button:hover { color: var(--alb-ink); border-color: var(--alb-accent); }

/* timeline */
.alb-anchors { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px; }
.alb-anchors button { padding: 6px 14px; border-radius: 999px; border: 1px solid var(--alb-line); background: var(--alb-glass-strong); font-size: 13px; color: var(--alb-ink2); cursor: pointer; transition: all 0.2s; min-height: 36px; }
.alb-anchors button:hover { color: var(--alb-ink); border-color: var(--alb-accent); }
.alb-tl-group { margin-bottom: 34px; scroll-margin-top: 96px; }
.alb-tl-head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 14px; }
.alb-tl-head h2 { font-size: 21px; margin: 0; }
.alb-tl-head span { font-size: 13px; color: var(--alb-ink3); }
.alb-tl-head::after { content: ""; flex: 1; height: 1px; background: var(--alb-line); }
.alb-tl-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.alb-tile-tl { margin: 0; aspect-ratio: 4/3; }
.alb-tile-tl.wide { grid-column: span 2; }

/* other files / subfolders */
.alb-other { margin-top: 26px; }
.alb-other-head { font-size: 16px; font-weight: 700; margin-bottom: 10px; }
.alb-subfolders { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
.alb-subfolder { display: flex; align-items: center; gap: 12px; border: 1px solid var(--alb-line); background: var(--alb-glass-strong); border-radius: 16px; padding: 10px 16px 10px 10px; cursor: pointer; font-size: 14px; color: var(--alb-ink); box-shadow: var(--alb-shadow-sm); transition: transform 0.28s cubic-bezier(0.22,0.9,0.3,1), box-shadow 0.28s ease; text-align: left; }
.alb-subfolder:hover { transform: translateY(-2px); box-shadow: var(--alb-shadow); }
.alb-subfolder .file-icon { margin-right: 0;  width: 46px; height: 46px; padding: 0; border-radius: 12px; overflow: hidden; position: relative; flex: none; display: flex; align-items: center; justify-content: center; }
.alb-subfolder .tile-folder { background: linear-gradient(135deg, #2aa79b, #1f7a8c); }
.alb-subfolder .tile-folder svg { fill: #fff; display: block; }
.alb-subfolder-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.alb-subfolder-name { font-weight: 600; display: inline-flex; align-items: center; gap: 8px; }
.alb-subfolder-sub { font-size: 12.5px; color: var(--alb-ink3); }
.alb-other-list { list-style: none; margin: 0; padding: 0; }
.alb-other-list li { display: flex; justify-content: space-between; padding: 9px 4px; border-bottom: 1px solid var(--alb-line); font-size: 14px; }
.alb-other-list button { background: none; border: 0; cursor: pointer; font-size: 14px; color: inherit; text-align: left; }

/* album tile in folder rows (same base as .file-icon) */
.alb-card-collage { padding: 0; }
.alb-card-collage > img { position: absolute; object-fit: cover; border-radius: 0; }
.alb-card-collage > img:nth-child(1) { left: 0; top: 0; width: calc(61% - 1px); height: 100%; }
.alb-card-collage > img:nth-child(2) { right: 0; top: 0; width: calc(39% - 1px); height: calc(33.334% - 1px); }
.alb-card-collage > img:nth-child(3) { right: 0; top: calc(33.334% + 1px); width: calc(39% - 1px); height: calc(33.333% - 2px); }
.alb-card-collage > img:nth-child(4) { right: 0; bottom: 0; width: calc(39% - 1px); height: calc(33.333% - 1px); }
.alb-card-collage > img:only-of-type { width: 100%; height: 100%; }
.alb-card-corner { position: absolute; right: 3px; bottom: 3px; width: 16px; height: 16px; border-radius: 50%; display: grid; place-items: center; background: #26747e; color: #fff; box-shadow: 0 1px 5px rgba(0,0,0,0.4); }
html[data-skin="starship"] .alb-card-corner { background: #0891b2; }
.alb-card-corner svg { width: 10px; height: 10px; }
.alb-badge-solid { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; padding: 2.5px 9px; border-radius: 999px; background: #26747e; color: #fff; flex: none; margin-left: 8px; vertical-align: 2px; }
html[data-skin="starship"] .alb-badge-solid { background: #00e5ff; color: #03222b; }
.alb-row-title { display: flex; align-items: center; min-width: 0; }
.alb-row-title > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* viewer */
.alb-viewer, .alb-show { position: fixed; inset: 0; z-index: 1200; background: var(--alb-viewer-bg); color: #fff; display: flex; flex-direction: column; animation: alb-fade 0.32s ease both; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
@keyframes alb-fade { from { opacity: 0; } to { opacity: 1; } }
.alb-ov-top { display: flex; align-items: center; gap: 12px; padding: 14px clamp(14px, 3vw, 28px); }
.alb-counter { font-size: 13.5px; color: rgba(255,255,255,0.75); letter-spacing: 0.08em; white-space: nowrap; }
.alb-ov-fname { font-size: 14.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.alb-icon-btn { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: #fff; cursor: pointer; transition: all 0.2s; flex: none; }
.alb-icon-btn:hover { background: rgba(255,255,255,0.22); }
.alb-icon-btn svg { width: 19px; height: 19px; }
.alb-stage { position: relative; flex: 1; display: grid; place-items: center; min-height: 0; padding: 0 clamp(8px, 6vw, 92px); overflow: hidden; }
.alb-frame { position: relative; max-height: 100%; display: grid; place-items: center; }
.alb-main { max-width: min(1080px, 100%); max-height: calc(100dvh - 238px); width: auto; height: auto; border-radius: 14px; box-shadow: 0 30px 80px -20px rgba(0,0,0,0.8); animation: alb-zoom-in 0.42s cubic-bezier(0.22,0.9,0.3,1) both; cursor: grab; }
.alb-main.slide-l { animation: alb-slide-l 0.38s cubic-bezier(0.22,0.9,0.3,1) both; }
.alb-main.slide-r { animation: alb-slide-r 0.38s cubic-bezier(0.22,0.9,0.3,1) both; }
@keyframes alb-zoom-in { from { opacity: 0; transform: scale(0.965); } to { opacity: 1; transform: none; } }
@keyframes alb-slide-l { from { opacity: 0.25; transform: translateX(46px); } to { opacity: 1; transform: none; } }
@keyframes alb-slide-r { from { opacity: 0.25; transform: translateX(-46px); } to { opacity: 1; transform: none; } }
.alb-main-video { max-width: min(1080px, 100%); max-height: calc(100dvh - 238px); border-radius: 14px; box-shadow: 0 30px 80px -20px rgba(0,0,0,0.8); }
.alb-nav { position: absolute; top: 50%; transform: translateY(-50%); z-index: 2; }
.alb-prev { left: clamp(10px, 2.4vw, 30px); }
.alb-next { right: clamp(10px, 2.4vw, 30px); }
.alb-exifbar { display: flex; align-items: center; gap: 10px 26px; flex-wrap: wrap; padding: 14px clamp(16px, 3vw, 30px) calc(16px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid rgba(255,255,255,0.13); }
.alb-exif-item { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: rgba(255,255,255,0.88); }
.alb-exif-item svg { width: 16px; height: 16px; color: rgba(255,255,255,0.6); }
.alb-exif-item small { display: block; font-size: 11px; color: rgba(255,255,255,0.55); line-height: 1.25; }
.alb-exif-actions { margin-left: auto; display: flex; gap: 9px; flex-wrap: wrap; }
.alb-act { display: inline-flex; align-items: center; gap: 7px; padding: 9px 16px; border-radius: 999px; font-size: 13.5px; font-weight: 600; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.22); color: #fff; cursor: pointer; transition: all 0.2s; min-height: 40px; }
.alb-act:hover { background: rgba(255,255,255,0.22); }
.alb-act.primary { background: var(--alb-accent); color: var(--alb-on-accent); border-color: transparent; }
.alb-act svg { width: 15px; height: 15px; }
.alb-toast { position: absolute; left: 50%; bottom: 96px; transform: translateX(-50%); background: rgba(10,28,34,0.94); border: 1px solid rgba(255,255,255,0.25); color: #fff; padding: 10px 20px; border-radius: 999px; font-size: 14px; box-shadow: 0 18px 44px -12px rgba(0,0,0,0.55); animation: alb-rise 0.34s cubic-bezier(0.22,0.9,0.3,1) both; white-space: nowrap; }

/* slideshow */
.alb-show { background: #000; z-index: 1300; }
.alb-show-stage { position: absolute; inset: 0; overflow: hidden; background: #000; }
.alb-show-layer { position: absolute; inset: 0; opacity: 0; transition: opacity 1.15s ease; }
.alb-show-layer.on { opacity: 1; }
.alb-show-layer img, .alb-show-layer video { width: 100%; height: 100%; object-fit: cover; animation: alb-kenburns 7.5s ease-out both; display: block; }
.alb-show-layer.alt img, .alb-show-layer.alt video { animation-name: alb-kenburns-alt; }
@keyframes alb-kenburns { from { transform: scale(1.02) translate(0,0); } to { transform: scale(1.14) translate(-1.6%,1.2%); } }
@keyframes alb-kenburns-alt { from { transform: scale(1.14) translate(1.6%,-1%); } to { transform: scale(1.03) translate(0,0); } }
.alb-show-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.34), transparent 26%, transparent 62%, rgba(0,0,0,0.62)); pointer-events: none; }
.alb-show-loading { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 4; display: flex; align-items: center; gap: 10px; color: #fff; font-size: 14px; background: rgba(0,0,0,0.45); padding: 10px 18px; border-radius: 999px; -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
.alb-show-loading i { width: 16px; height: 16px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.35); border-top-color: #fff; animation: alb-spin 0.8s linear infinite; }
@keyframes alb-spin { to { transform: rotate(360deg); } }
.alb-show-error { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 4; text-align: center; color: #fff; background: rgba(0,0,0,0.55); padding: 22px 28px; border-radius: 18px; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.alb-show-error p { margin: 0 0 14px; font-size: 15px; }
.alb-show-error button { margin: 0 5px; padding: 8px 20px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.4); background: rgba(255,255,255,0.14); color: #fff; font-size: 14px; cursor: pointer; }
.alb-show-error button:hover { background: rgba(255,255,255,0.28); }
.alb-show-top { position: absolute; top: 0; left: 0; right: 0; z-index: 3; }
.alb-show-cap { position: absolute; left: clamp(18px, 4vw, 48px); bottom: calc(86px + env(safe-area-inset-bottom, 0px)); z-index: 2; animation: alb-rise 0.7s ease both; color: #fff; }
.alb-show-cap-a { font-size: clamp(22px, 3.6vw, 34px); font-weight: 700; line-height: 1.25; text-shadow: 0 2px 20px rgba(0,0,0,0.5); }
.alb-show-cap-b { font-size: 14px; color: rgba(255,255,255,0.85); margin-top: 4px; }
.alb-show-bar { position: absolute; left: 0; right: 0; bottom: 0; z-index: 3; display: flex; align-items: center; gap: 12px; padding: 16px clamp(16px, 3vw, 30px) calc(16px + env(safe-area-inset-bottom, 0px)); }
.alb-show-bar .alb-icon-btn svg { fill: currentColor; stroke: none; }
.alb-music-vol { width: 84px; accent-color: #fff; cursor: pointer; }
.alb-show-audio { display: none; }
.alb-icon-btn.alb-music-err { border-color: rgba(255,120,120,0.85); color: #ffb4b4; }
.alb-segments { flex: 1; min-width: 0; display: flex; gap: 5px; }
.alb-segments i { flex: 1; min-width: 0; height: 3.5px; border-radius: 99px; background: rgba(255,255,255,0.3); overflow: hidden; position: relative; }
.alb-segments i b { position: absolute; inset: 0; background: #fff; transform-origin: left; transform: scaleX(0); }
.alb-segments i.done b { transform: scaleX(1); }
.alb-segments i.now b { animation: alb-seg-fill 3600ms linear both; }
.alb-segments i.now.paused b { animation-play-state: paused; }
@keyframes alb-seg-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }

@media (max-width: 1020px) {
  .alb-masonry { columns: 3; }
  .alb-tl-grid { grid-template-columns: repeat(3, 1fr); }
}
@media (max-width: 680px) {
  .alb-masonry { columns: 2; column-gap: 10px; }
  .alb-tile { margin-bottom: 10px; border-radius: 13px; }
  .alb-tl-grid { grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .alb-hero { min-height: 240px; }
  .alb-seg { width: 100%; }
  .alb-seg button { flex: 1; justify-content: center; padding: 8px 6px; }
  .alb-stage { padding: 0 6px; }
  .alb-main, .alb-main-video { max-height: calc(100dvh - 300px); }
  .alb-nav { width: 44px; height: 44px; }
  /* Slideshow bar on phones: segments take their own row so
     prev/pause/next/music can never be pushed off-screen by a
     long segment strip (2026-12-28 field report); volume slider
     hides (iOS ignores element volume anyway). */
  .alb-show-bar { flex-wrap: wrap; gap: 8px 10px;
    padding: 12px calc(14px + env(safe-area-inset-right, 0px))
      calc(12px + env(safe-area-inset-bottom, 0px))
      calc(14px + env(safe-area-inset-left, 0px)); }
  .alb-show-bar .alb-segments { order: -1; flex-basis: 100%; }
  .alb-show-bar .alb-icon-btn { width: 44px; height: 44px; }
  .alb-show-bar .alb-music-vol { display: none; }
  .alb-show-cap { bottom: calc(124px + env(safe-area-inset-bottom, 0px));
    left: calc(18px + env(safe-area-inset-left, 0px));
    right: calc(18px + env(safe-area-inset-right, 0px)); }
  .alb-show-top { padding-top: calc(14px + env(safe-area-inset-top, 0px)); }
  .alb-exifbar { gap: 9px 18px; }
  .alb-exif-actions { margin-left: 0; width: 100%; }
  .alb-act { flex: 1; justify-content: center; padding: 10px 8px; }
}
.alb-select-btn { padding: 8px 16px; border-radius: 999px; border: 1px solid var(--alb-line); background: var(--alb-glass-strong); color: var(--alb-ink2); font: inherit; font-size: 13.5px; cursor: pointer; min-height: 38px; }
.alb-select-btn.on { background: var(--alb-accent); color: var(--alb-on-accent); }
.alb-check { position: absolute; top: 10px; right: 10px; z-index: 3; width: 28px; height: 28px; border-radius: 50%; border: 2px solid rgba(255,255,255,.9); background: rgba(8,24,29,.35); color: transparent; display: flex; align-items: center; justify-content: center; }
.alb-check svg { width: 16px; height: 16px; }
.alb-check.on { background: var(--alb-accent); color: #fff; }
.alb-main { -webkit-touch-callout: default; }
.alb-save-hint { position: absolute; inset: 0; z-index: 6; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: #fff; background: rgba(4,16,20,.45); text-align: center; animation: alb-rise .3s ease both; }
.alb-save-hint b { font-size: 20px; }
.alb-save-hint small { color: rgba(255,255,255,.85); font-size: 13px; }
.alb-save-ring { position: relative; width: 64px; height: 64px; border-radius: 50%; border: 2px solid rgba(255,255,255,.9); margin-bottom: 6px; }
.alb-save-ring i { position: absolute; inset: -2px; border-radius: 50%; border: 2px solid rgba(255,255,255,.9); animation: alb-save-pulse 1.6s ease-out infinite; }
@keyframes alb-save-pulse { 0% { transform: scale(.8); opacity: 1; } 100% { transform: scale(1.35); opacity: 0; } }
.alb-batch-bar { position: fixed; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 900; display: flex; align-items: center; gap: 14px; padding: 10px 12px 10px 20px; border-radius: 999px; background: rgba(10,28,34,.94); color: #fff; box-shadow: 0 18px 44px -12px rgba(0,0,0,.55); font-family: "ZhuZiAWan", -apple-system, sans-serif; white-space: nowrap; }
.alb-batch-clear { background: none; border: 0; color: rgba(255,255,255,.75); font: inherit; cursor: pointer; min-height: 40px; }
.alb-batch-save { border: 0; border-radius: 999px; padding: 10px 20px; background: #2f8b96; color: #fff; font: inherit; font-weight: 700; cursor: pointer; min-height: 44px; }
.alb-batch-save:disabled { opacity: .45; cursor: default; }
.alb-batch-sheet { position: fixed; inset: 0; z-index: 1100; font-family: "ZhuZiAWan", -apple-system, sans-serif; }
.alb-batch-shade { position: absolute; inset: 0; background: rgba(8,20,24,.66); }
.alb-batch-card { position: absolute; left: 50%; bottom: calc(22px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); width: min(400px, calc(100vw - 40px)); box-sizing: border-box; padding: 22px; border-radius: 24px; background: rgba(255,255,255,.96); color: #173f45; box-shadow: 0 24px 60px rgba(0,0,0,.35); animation: alb-batch-rise .34s cubic-bezier(.22,.9,.3,1) both; }
@keyframes alb-batch-rise { from { opacity: 0; transform: translate(-50%, 16px); } to { opacity: 1; transform: translate(-50%, 0); } }
.alb-batch-card h2 { margin: 0 0 8px; font-size: 19px; }
.alb-batch-card p { margin: 0; color: #41666d; font-size: 14px; line-height: 1.65; }
.alb-batch-actions { display: flex; gap: 10px; margin-top: 18px; }
.alb-batch-actions button { flex: 1; }
.alb-batch-ghost { border: 1px solid rgba(47,139,150,.4); background: transparent; color: #256b73; border-radius: 999px; font: inherit; font-weight: 700; cursor: pointer; min-height: 44px; }
html[data-skin="starship"] .alb-batch-card { background: rgba(10,18,38,.94); color: #e8f6ff; border: 1px solid rgba(0,229,255,.35); }
html[data-skin="starship"] .alb-batch-card p { color: #9fc6d8; }
html[data-skin="starship"] .alb-batch-save { background: #00b8cc; color: #02131a; }
.alb-save-toast { position: fixed; left: 50%; bottom: calc(86px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 950; background: rgba(10,28,34,.94); color: #fff; padding: 10px 20px; border-radius: 999px; font-size: 14px; font-family: "ZhuZiAWan", -apple-system, sans-serif; white-space: nowrap; }
@media (prefers-reduced-motion: reduce) {
  .alb *, .alb *::before, .alb *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
</style>
