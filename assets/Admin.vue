<template>
  <div class="admin-page">
    <!-- 登录页：整页表单，杜绝遮罩冒泡误关 -->
    <div v-if="view === 'login'" class="admin-login">
      <h1><a class="admin-home-link" href="/" title="回到网盘首页" aria-label="回到网盘首页"><img src="/assets/homescreen.png?v=20270102-01" alt="" />FlarePan 管理后台</a></h1>
      <form class="admin-form" @submit.prevent="doLogin">
        <label for="admin-login-user">账号
          <input id="admin-login-user" ref="loginUserInput" v-model="loginUser" placeholder="账号" autocomplete="username" autofocus />
        </label>
        <label for="admin-login-pass">密码
          <input
            id="admin-login-pass"
            v-model="loginPass"
            type="password"
            placeholder="密码"
            autocomplete="current-password" />
        </label>
        <div v-if="loginError" class="admin-error" role="alert">{{ loginError }}</div>
        <button
          type="submit"
          :disabled="loginBusy"
          class="admin-btn-primary">
          {{ loginBusy ? "登录中…" : "登录" }}
        </button>
        <a v-if="prismEnabled" class="admin-prism-link"
          href="/api/auth/prism/login?next=/admin">使用统一登录</a>
      </form>
    </div>

    <!-- 控制台 -->
    <div v-else class="admin-console">
      <div class="admin-bar">
        <h1><a class="admin-home-link" href="/" title="回到网盘首页" aria-label="回到网盘首页"><img src="/assets/homescreen.png?v=20270102-01" alt="" />FlarePan 管理后台</a></h1>
        <span v-if="user" class="admin-who">当前账号：{{ user }}</span>
        <button @click="doLogout" class="admin-btn">退出</button>
      </div>
      <div class="admin-layout">
        <div class="admin-nav-shell" :class="{ 'nav-at-start': navAtStart, 'nav-at-end': navAtEnd }">
        <nav class="admin-sidebar" ref="adminNav" aria-label="后台导航" @scroll="onNavScroll">
          <button class="admin-nav-item" data-tab="overview" :class="{ on: tab === 'overview' }" @click="switchTab('overview')">
            <span class="admin-nav-label">概览</span>
          </button>
          <div v-for="group in navGroups" :key="group.id" class="admin-nav-group">
            <div class="admin-nav-group-title">{{ group.label }}</div>
            <button v-for="item in group.items" :key="item.id" class="admin-nav-item" :data-tab="item.id" :class="{ on: tab === item.id }" @click="switchTab(item.id)">
              <span class="admin-nav-label">{{ item.label }}</span>
              <span v-if="item.badge !== null && item.badge !== undefined" class="admin-nav-badge">{{ item.badge }}</span>
            </button>
          </div>
          <div class="admin-nav-status">
            <span class="admin-status-dot" :class="{ ok: overviewOk, bad: !!overviewError }"></span>
            <span>{{ overviewStatusText }}</span>
          </div>
        </nav>
        </div>
        <main class="admin-main">
          <div v-if="globalError" class="admin-error">{{ globalError }}</div>

          <!-- 概览页 -->
          <section v-if="tab === 'overview'">
            <h2>概览</h2>
            <div v-if="overviewLoading && !overview" class="admin-ov-skeleton" aria-busy="true" aria-label="概览加载中">
              <div class="admin-ov-grid">
                <div v-for="i in 4" :key="i" class="admin-ov-card admin-ov-skel-card">
                  <div class="admin-skel admin-skel-num"></div>
                  <div class="admin-skel admin-skel-label"></div>
                  <div class="admin-skel admin-skel-sub"></div>
                </div>
              </div>
              <div class="admin-skel admin-skel-line"></div>
              <div class="admin-skel admin-skel-line short"></div>
            </div>
            <div v-else-if="overviewError && !overview" class="admin-error">{{ overviewError }} <button @click="loadOverview(true)">重试</button></div>
            <div v-else-if="overview">
              <div class="admin-ov-grid">
                <div class="admin-ov-card">
                  <div class="admin-ov-num">{{ formatSize(overview.storage.totalBytes) }}</div>
                  <div class="admin-ov-label">存储用量</div>
                  <div v-if="overview.storage.totalMb" class="admin-ov-bar"><div class="admin-ov-bar-fill" :style="{ width: storagePct + '%' }"></div></div>
                  <div v-else class="admin-ov-bar"><div class="admin-ov-bar-fill is-unlimited" title="不限量"></div></div>
                  <div v-if="overview.storage.totalMb" class="admin-ov-sub">共 {{ formatSize(overview.storage.totalMb * 1024 * 1024) }} · 已用 {{ storagePct }}%</div>
                  <div v-else class="admin-ov-sub">{{ overview.storage.fileCount }} 个对象 · 不限量</div>
                </div>
                <div class="admin-ov-card">
                  <div class="admin-ov-num">{{ overview.shares.count }}</div>
                  <div class="admin-ov-label">分享中</div>
                  <div class="admin-ov-sub" :title="overview.shares.recent[0] ? overview.shares.recent[0].prefix : ''">{{ overview.shares.count ? '最近：' + (overview.shares.recent[0] ? overview.shares.recent[0].prefix : '') : '还没有分享' }}</div>
                </div>
                <div class="admin-ov-card">
                  <div class="admin-ov-num">{{ overview.mounts.enabled.length }}</div>
                  <div class="admin-ov-label">挂载</div>
                  <div class="admin-ov-sub">{{ overview.mounts.enabled.length ? overview.mounts.enabled.map((p) => p.name).join('、') + ' 已配置' : '未配置第三方挂载' }}</div>
                </div>
                <div class="admin-ov-card">
                  <div class="admin-ov-num">{{ overview.accounts.count }}</div>
                  <div class="admin-ov-label">账号</div>
                  <div class="admin-ov-sub">{{ overview.accounts.adminCount }} 个管理员</div>
                </div>
              </div>
              <p class="admin-ov-sentence">{{ overviewSentence }}</p>
              <h3 class="admin-ov-h3">最近分享</h3>
              <ul class="admin-ov-activity">
                <li v-for="a in overview.shares.recent" :key="a.slug">
                  <span class="admin-ov-act-icon" aria-hidden="true">
                    <MimeIcon v-if="a.kind !== 'file'" folder :size="22" />
                    <MimeIcon v-else :name="a.name || a.prefix || ''" :content-type="a.contentType || ''" :size="22" />
                  </span>
                  <span class="admin-ov-act-kind">{{ a.typeLabel || '分享' }}</span>
                  <span class="admin-ov-act-main" :title="(a.prefix || '/') + (a.slug ? ' · ' + a.slug : '')">{{ a.prefix || '/' }}<span v-if="a.slug"> · {{ a.slug }}</span></span>
                  <span :class="'admin-ov-act-status is-' + recentShareStatus(a)">{{ recentShareStatusText(a) }}</span>
                  <span class="admin-ov-act-time">{{ formatTime(a.createdAt) }}</span>
                </li>
                <li v-if="!overview.shares.recent || !overview.shares.recent.length" class="admin-ov-act-empty">暂无分享</li>
              </ul>
              <div class="admin-ov-actions">
                <button class="admin-btn-primary" @click="switchTab('files')">上传文件</button>
                <button class="admin-btn" @click="switchTab('shares')">新建分享</button>
                <button class="admin-btn" @click="switchTab('mounts')">添加挂载</button>
              </div>
            </div>
          </section>

          <!-- 文件页 -->
          <section v-if="tab === 'files'">
        <h2>文件</h2>
        <div class="admin-row">
          <span class="admin-cwd" :title="cwd || '/'">当前目录：{{ cwd || "/" }}</span>
        </div>
        <div class="admin-file-toolbar">
          <label class="admin-file-search" :class="{ 'has-search': !!fileSearch }">
            <span class="admin-sr-only">搜索全部文件</span>
            <input v-model="fileSearch" type="search" placeholder="搜索全部文件" aria-label="搜索全部文件" />
            <button v-if="fileSearch" type="button" class="admin-search-clear" aria-label="清除搜索" @click="fileSearch = ''">✕</button>
          </label>
          <span v-if="fileSearch.trim()" class="admin-file-count">找到 {{ globalSearchTotal }} 个</span>
          <div class="admin-file-sort" role="group" aria-label="排序方式">
            <button type="button" :class="{ on: fileSortKey === 'name' }" @click="onFileSort('name')">名称{{ fileSortArrow('name') }}</button>
            <button type="button" :class="{ on: fileSortKey === 'size' }" @click="onFileSort('size')">大小{{ fileSortArrow('size') }}</button>
            <button type="button" :class="{ on: fileSortKey === 'date' }" @click="onFileSort('date')">修改时间{{ fileSortArrow('date') }}</button>
          </div>
        </div>
        <div v-if="filesError" class="admin-error">{{ filesError }} <button @click="fetchFilesAdmin">重试</button></div>
        <!-- 加载态只在列表为空时占位；有旧列表时保留旧列表、顶部一条
             细加载条，切文件夹不再整列表闪白。 -->
        <div v-if="filesLoading && !files.length && !folders.length" class="admin-loading" role="status"><span class="admin-spinner" aria-hidden="true"></span>正在加载…</div>
        <div v-if="filesLoading && (files.length || folders.length)" class="list-loading-bar"></div>
        <div v-if="fileSearch.trim()" class="admin-global-search" role="region" aria-label="全盘搜索结果">
          <div class="admin-global-search-head" role="status">
            <span v-if="globalSearchLoading">正在全盘搜索…</span>
            <span v-else-if="globalSearchError">搜索失败，请重试</span>
            <span v-else>全盘找到 {{ globalSearchTotal }} 个{{ globalSearchTruncated ? '（结果较多，只显示前一部分）' : '' }}</span>
            <span class="admin-global-search-scope">范围：我的网盘全部文件夹</span>
            <button v-if="globalSearchError" type="button" @click="runGlobalSearch(true)">重试</button>
          </div>
          <ul class="admin-list">
            <li v-for="r in globalSearchResults" :key="r.kind + ':' + r.key" class="admin-file-row">
              <div class="admin-file-icon"><MimeIcon v-if="r.kind === 'folder'" folder /><MimeIcon v-else :name="r.key || ''" :content-type="r.httpMetadata ? r.httpMetadata.contentType : ''" /></div>
              <div class="admin-file-info">
                <span class="admin-file-name" :title="r.name">{{ r.name }}</span>
                <span class="admin-file-meta" :title="r.parent || '根目录'">{{ r.parent || '根目录' }}{{ r.kind === 'file' ? ' · ' + formatDate(r.uploaded) + ' · ' + formatSize(r.size) : ' · 文件夹' }}</span>
              </div>
              <div class="admin-file-actions">
                <button @click="openGlobalSearchResult(r)">{{ r.kind === 'folder' ? '打开' : '定位' }}</button>
                <button v-if="r.kind === 'file'" class="admin-danger" @click="deleteItem(r.key)">删除</button>
                <button v-else class="admin-danger" @click="deleteFolder(r.key)">删除</button>
              </div>
            </li>
          </ul>
          <div v-if="!globalSearchLoading && !globalSearchError && !globalSearchResults.length" class="admin-empty">没有找到匹配的文件<br /><span>已搜索全部文件夹。</span><br /><button @click="fileSearch = ''">清除搜索</button></div>
          <div v-if="globalSearchResults.length < globalSearchTotal" style="margin:16px 0;text-align:center">
            <button :disabled="globalSearchLoadingMore" @click="loadMoreGlobalSearch">{{ globalSearchLoadingMore ? '正在加载…' : '加载更多结果' }}</button>
          </div>
        </div>
        <ul v-if="!fileSearch.trim() && (visibleFiles.length || visibleFolders.length || cwd !== '' || !filesLoading)" class="admin-list">
          <li
            v-if="cwd !== ''"
            class="admin-file-row admin-up-row"
            @click="goUp">
            <div class="admin-file-icon"><MimeIcon folder /></div>
            <div class="admin-file-info">
              <span class="admin-file-name">返回上级目录</span>
            </div>
          </li>
          <li v-for="f in visibleFolders" :key="f" class="admin-file-row" :class="{ 'admin-search-highlight': highlightKey === f }" :data-highlight-key="f">
            <div class="admin-file-icon"><MimeIcon folder /></div>
            <div class="admin-file-info">
              <span class="admin-file-name admin-folder-name" :title="folderDisplayName(f)" @click="enterFolder(f)">{{ folderDisplayName(f) }}</span>
              <span class="admin-file-meta">文件夹</span>
            </div>
            <div class="admin-file-actions">
              <button v-if="shortenEnabled" @click="copyShortLink('/?p=' + encodeURIComponent(f))">复制短链</button>
              <button @click="renameFolder(f)">改名</button>
              <button
                @click="deleteFolder(f)"
                class="admin-danger">删除</button>
            </div>
          </li>
          <li v-for="file in visibleFiles" :key="file.key" class="admin-file-row" :class="{ 'admin-search-highlight': highlightKey === file.key }" :data-highlight-key="file.key">
            <div class="admin-file-icon">
              <MimeIcon :name="file.key || ''" :content-type="file.httpMetadata ? file.httpMetadata.contentType : ''"
                :thumbnail="file.albumThumb && file.albumThumb.t
                  ? file.albumThumb.t
                  : (file.customMetadata && file.customMetadata.thumbnail
                    ? `/raw/_$flaredrive$/thumbnails/${file.customMetadata.thumbnail}.png`
                    : null)" />
            </div>
            <div class="admin-file-info">
              <span
                class="admin-file-name" :title="file.key.split('/').pop()">{{ file.key.split("/").pop() }}</span>
              <span class="admin-file-meta">{{ formatDate(file.uploaded) }} · {{ formatSize(file.size) }}</span>
            </div>
            <div class="admin-file-actions">
              <a :href="'/raw/' + file.key.split('/').map(encodeURIComponent).join('/')" target="_blank">预览/下载</a>
              <button v-if="shortenEnabled" @click="copyShortLink('/raw/' + file.key.split('/').map(encodeURIComponent).join('/'))">复制短链</button>
              <button @click="renameItem(file.key)">改名</button>
              <button @click="moveItem(file.key)">移动</button>
              <button
                @click="deleteItem(file.key)"
                class="admin-danger">删除</button>
            </div>
          </li>
        </ul>
        <div v-else-if="!fileSearch.trim() && !filesLoading && !files.length && !folders.length && !filesError" class="admin-empty">没有文件</div>
        <div class="admin-box" @dragover.prevent @drop.prevent="onDropFiles">
          <h3>上传到当前目录</h3>
          <input
            type="file"
            ref="uploadInput"
            multiple
            @change="onPickFiles"
            :disabled="uploading"
            style="display: none" />
          <input
            type="file"
            ref="uploadFolderInput"
            webkitdirectory
            @change="onPickFolder"
            :disabled="uploading"
            style="display: none" />
          <div class="admin-row">
            <button @click="pickFiles" :disabled="uploading">选择文件</button>
            <button @click="pickFolder" :disabled="uploading">选择文件夹</button>
            <button
              @click="startUploadBatch"
              :disabled="uploading || !uploadQueue.length"
              class="admin-btn-primary">{{ uploading ? '上传中…' : '开始上传' }}</button>
          </div>
          <div v-if="uploading" class="admin-busy">正在上传 {{ uploadBatchIndex }}/{{ uploadBatchCount }} · {{ totalPercent }}% · {{ formatSize(uploadBatchLoaded) }}/{{ formatSize(uploadBatchTotal) }}</div>
          <div v-if="uploadQueue.length" class="admin-upload-queue">
            <div v-for="row in uploadQueue" :key="row.id" class="admin-upload-row">
              <div class="admin-upload-row-top">
                <span class="admin-upload-name" :title="row.name">{{ row.name }}</span>
                <span :class="'admin-upload-pill admin-upload-pill-' + row.status">{{ uploadStatusText(row) }}</span>
              </div>
              <div class="admin-progress">
                <div class="admin-progress-fill" :style="{ width: row.percent + '%' }"></div>
              </div>
              <div class="admin-upload-row-bottom">
                <span class="admin-upload-meta">{{ formatSize(row.loaded) }} / {{ formatSize(row.size) }} · {{ row.percent }}%</span>
                <span v-if="row.error" class="admin-upload-error">{{ row.error }}</span>
                <span v-if="row.note" class="admin-upload-note">{{ row.note }}</span>
                <span class="admin-upload-actions">
                  <button
                    v-if="row.status === 'skipped'"
                    @click="removeRow(row)"
                    :disabled="uploading">知道了</button>
                  <button
                    v-if="row.status === 'failed' || row.status === 'cleaned'"
                    @click="retryRow(row)"
                    :disabled="uploading">重试</button>
                  <button
                    v-if="row.status === 'failed' || row.status === 'cleaned'"
                    @click="cleanAndRetryRow(row)"
                    :disabled="uploading">清理并重试</button>
                  <button
                    v-if="row.status !== 'uploading' && row.status !== 'skipped'"
                    @click="removeRow(row)"
                    :disabled="uploading">移除</button>
                </span>
              </div>
            </div>
          </div>
          <div v-if="uploadQueue.length" class="admin-upload-batchbar">
            <button @click="retryAllFailed" :disabled="uploading || !hasFailedRows">重试全部失败</button>
            <button @click="clearDoneRows" :disabled="uploading || !hasDoneRows">清空已完成</button>
            <div v-if="uploadBatchCount" class="admin-upload-totalbar">
              <span class="admin-upload-total">总进度 {{ formatSize(uploadBatchLoaded) }} / {{ formatSize(uploadBatchTotal) }} · {{ totalPercent }}%</span>
              <div class="admin-progress">
                <div class="admin-progress-fill" :style="{ width: totalPercent + '%' }"></div>
              </div>
            </div>
          </div>
          <div v-if="uploadSummary" class="admin-ok">{{ uploadSummary }}</div>
          <div v-if="uploadError" class="admin-error">{{ uploadError }}</div>
        </div>
        <div class="admin-box">
          <h3>新建文件夹</h3>
          <label class="admin-sr-only" for="admin-new-folder">文件夹名称</label>
          <input id="admin-new-folder" v-model="newFolderName" placeholder="文件夹名称" @keyup.enter="mkdirItem" />
          <button @click="mkdirItem">新建</button>
        </div>
      </section>

      <!-- 受保护文件夹页：勾选即自动保存，无两步歧义；增加保护走文件夹选择器，不手输前缀 -->
      <section v-if="tab === 'protection'">
        <h2>受保护文件夹</h2>
        <details class="admin-help"><summary>说明</summary><p>未登录访客看不到这些文件夹，也打不开里面的文件。勾选或取消勾选会立即保存，立即生效。点 ▸ 可展开子文件夹，任意深度都能勾选；勾选父级后其下内容在读取时一并被挡，子级不会被自动勾选。</p></details>
        <div v-if="protCorrupted" class="admin-warn">配置损坏：下方列表以服务端为准。如列表无误，点“用当前列表覆盖修复”即可覆盖损坏的配置；平时勾选或取消勾选一项也会自动覆盖。</div>
        <div v-if="protCorrupted" class="admin-row">
          <button
            @click="repairProtection"
            :disabled="protBusy"
            class="admin-btn-primary">用当前列表覆盖修复</button>
        </div>
        <div v-if="protError" class="admin-error">{{ protError }}</div>
        <div v-if="protOk" class="admin-ok">{{ protOk }}</div>
        <div v-if="protBusy" class="admin-busy">保存中…</div>
        <div v-if="protFoldersLoading" class="admin-loading" role="status"><span class="admin-spinner" aria-hidden="true"></span>正在加载…</div>
        <div v-else>
          <ul class="admin-list">
            <li v-for="row in protTreeRows" :key="row.key">
              <template v-if="row.kind === 'folder'">
                <div
                  class="admin-tree-row"
                  :style="{ paddingLeft: (row.depth * 16) + 'px' }">
                  <button
                    class="admin-tree-exp"
                    :disabled="!!protTreeLoading[row.prefix]"
                    @click="toggleTreeNode(row)">{{ protTreeExpanded[row.prefix] ? "▾" : "▸" }}</button>
                  <label class="admin-check-row admin-tree-check">
                    <input
                      type="checkbox"
                      :key="'tree:' + row.prefix + ':' + protSeq"
                      :checked="isProtected(row.prefix)"
                      :disabled="protBusy"
                      @change="toggleProtection(row.prefix, $event.target.checked)" />
                    <span class="admin-perm-folder-icon"><MimeIcon folder :size="14" /></span>
                    <span class="admin-name" :title="folderDisplayName(row.prefix)">{{ folderDisplayName(row.prefix) }}</span>
                    <span
                      v-if="isProtected(row.prefix)"
                      class="admin-prot-tag">受保护</span>
                    <span
                      v-else-if="isCoveredByAncestor(row.prefix)"
                      class="admin-tree-covered">已由父级覆盖</span>
                    <button
                      v-if="isProtected(row.prefix)"
                      @click="shareFolder(row.prefix)">分享</button>
                  </label>
                </div>
                <div v-if="protTreeLoading[row.prefix]" class="admin-tree-status" :style="{ paddingLeft: (row.depth * 16 + 32) + 'px' }">正在加载…</div>
                <div v-if="protTreeFailed.includes(row.prefix)" class="admin-tree-status" :style="{ paddingLeft: (row.depth * 16 + 32) + 'px' }">加载失败，点击 ▸ 重试</div>
              </template>
              <div v-else class="admin-tree-empty" :style="{ paddingLeft: (row.depth * 16 + 32) + 'px' }">空文件夹</div>
            </li>
          </ul>
          <div
            v-if="!protTreeRows.length && !protFoldersError"
            class="admin-empty">暂无文件夹</div>
          <div
            v-if="protFoldersError"
            class="admin-error">{{ protFoldersError }}</div>
          <div v-if="protOther.length">
            <h3 class="admin-subhead">其他已保护前缀</h3>
            <p class="admin-desc">这些前缀不在文件夹树里（文件夹已被删除，或所在分支加载失败），取消勾选即可解除保护。</p>
            <ul class="admin-list">
              <li v-for="p in protOther" :key="p">
                <label class="admin-check-row">
                  <input
                    type="checkbox"
                    :key="'other:' + p + ':' + protSeq"
                    :checked="true"
                    :disabled="protBusy"
                    @change="toggleProtection(p, $event.target.checked)" />
                  <span class="admin-name" :title="p">🔒 {{ p }}</span>
                </label>
                <button @click="shareFolder(p)">分享</button>
              </li>
            </ul>
          </div>
          <div class="admin-box">
            <h3>增加保护</h3>
            <p class="admin-desc">新文件夹先在文件页建好，再回来从树里选。</p>
            <div class="admin-row">
              <span>已选文件夹：{{ protPick || "未选择" }}</span>
              <button @click="openPicker('protection')">选择文件夹</button>
              <button
                @click="addProtection(protPick)"
                :disabled="protBusy || !protPick"
                class="admin-btn-primary">增加保护</button>
            </div>
          </div>
        </div>
      </section>

      <!-- 分享页 -->
      <section v-if="tab === 'shares'">
        <h2>分享</h2>
        <div v-if="shareError" class="admin-error">{{ shareError }}</div>
        <div v-if="shareOk" class="admin-ok">{{ shareOk }}</div>
        <div v-if="shareWarn" class="admin-warn">{{ shareWarn }}</div>
        <div class="admin-box share-create-box">
          <h3>新建分享</h3>
          <div class="share-create">
            <div class="share-create-field share-create-folder">
              <span class="share-create-label" id="admin-share-folder-label">文件夹</span>
              <button type="button" class="share-folder-field" aria-labelledby="admin-share-folder-label"
                :title="shareForm.prefix || '未选择文件夹'" @click="openPicker('share')">
                <span class="admin-perm-folder-icon"><MimeIcon folder :size="18" /></span>
                <span class="share-folder-field-text">
                  <span class="share-folder-field-name">{{ shareForm.prefix ? shareFolderName(shareForm.prefix) : '未选择文件夹' }}</span>
                  <span v-if="shareForm.prefix" class="share-folder-field-path">{{ shareForm.prefix }}</span>
                </span>
                <span class="share-folder-field-action">{{ shareForm.prefix ? '更换' : '选择文件夹' }}</span>
              </button>
            </div>
            <div class="share-create-field share-create-code">
              <label class="share-create-label" for="admin-share-code">提取码</label>
              <input
                id="admin-share-code"
                v-model="shareForm.code"
                autocomplete="off"
                placeholder="留空自动生成（4-12 位字母数字）" :disabled="shareForm.noCode" />
            </div>
            <div class="share-create-field share-create-expiry">
              <span class="share-create-label" id="admin-share-expires-label">有效期</span>
              <div class="admin-select">
                <button type="button" class="admin-select-btn" aria-haspopup="listbox"
                  :aria-expanded="openSelect === 'expiry'" aria-labelledby="admin-share-expires-label"
                  @click="toggleSelect('expiry')" @keydown="onSelectBtnKeydown('expiry', $event)">
                  <span class="admin-select-btn-label">{{ selectLabel(shareExpiryOptions, shareForm.expiresIn) }}</span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div v-if="openSelect === 'expiry'" class="admin-select-menu" role="listbox" aria-label="有效期">
                  <button v-for="o in shareExpiryOptions" :key="o.value" type="button" role="option"
                    :aria-selected="shareForm.expiresIn === o.value"
                    :class="{ on: shareForm.expiresIn === o.value }"
                    @click="pickSelect('expiry', o.value)"
                    @keydown="onSelectMenuKeydown($event)">
                    <span>{{ o.label }}</span>
                    <svg v-if="shareForm.expiresIn === o.value" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                  </button>
                </div>
              </div>
            </div>
            <label class="share-nocode-label share-create-nocode">
              <input type="checkbox" v-model="shareForm.noCode" />
              <span>无提取码</span>
            </label>
            <button
              @click="createShare"
              :disabled="shareBusy"
              class="admin-btn-primary share-create-btn">生成分享</button>
          </div>
        </div>
        <div v-if="shareResult" class="admin-box">
          <h3>分享已生成</h3>
          <div v-if="shareResultLink">链接：<code>{{ shareResultLink }}</code></div>
          <div v-else class="admin-error">分享链接返回异常，请在下方列表中查看该分享。</div>
          <div v-if="shareResult.code">提取码：<code>{{ shareResult.code }}</code>（在下方列表「链接管理」里随时可查看、修改）</div>
          <div v-else class="admin-desc">无提取码，打开链接即可访问。</div>
          <div class="admin-row">
            <button
              @click="copyShareResult"
              :disabled="!shareResultLink || !shareResult.code"
              class="admin-btn-primary">复制链接与提取码</button>
            <button @click="copyShareCodeLink" :disabled="!shareResultLink || !shareResult.code">复制带提取码的链接</button>
            <button @click="copyShareCodeShortLink()" :disabled="!shareResultLink || !shareResult.code">复制带提取码的短链</button>
            <button v-if="shortenEnabled && shareResult.slug" @click="copyShareShortLink(shareResult)">复制短链</button>
          </div>
        </div>
        <div v-if="shares.length" class="share-filter" role="toolbar" aria-label="分享筛选">
          <div class="share-filter-field share-filter-folder">
            <span id="share-filter-folder-label">文件夹</span>
            <button type="button" ref="shareFilterBtn" class="admin-select-btn share-tree-btn"
              aria-haspopup="tree" :aria-expanded="shareFilterOpen"
              aria-labelledby="share-filter-folder-label"
              :title="shareFilterPrefix === 'all' ? '全部文件夹' : shareFilterPrefix"
              @click="toggleShareFilterPanel" @keydown="onShareFilterBtnKeydown">
              <span class="admin-perm-folder-icon"><MimeIcon folder :size="16" /></span>
              <span class="share-tree-btn-text">
                <span class="share-tree-btn-name">{{ shareFilterLabel }}</span>
                <span v-if="shareFilterPrefix !== 'all'" class="share-tree-btn-path">{{ shareFilterPrefix }}</span>
              </span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div v-if="shareFilterOpen" class="share-tree-panel">
              <label class="admin-sr-only" for="share-filter-search">搜索文件夹</label>
              <input id="share-filter-search" ref="shareFilterSearch" type="text"
                v-model="shareFilterSearch" placeholder="搜索文件夹" autocomplete="off"
                @keydown="onShareTreeKeydown" />
              <ul class="share-tree" role="tree" aria-label="按文件夹筛选">
                <li role="none">
                  <button type="button" class="share-tree-main share-tree-all" role="treeitem"
                    :aria-selected="shareFilterPrefix === 'all'"
                    :class="{ on: shareFilterPrefix === 'all' }"
                    @click="pickShareFilter('all')" @keydown="onShareTreeKeydown">
                    <span class="share-tree-exp-spacer" aria-hidden="true"></span>
                    <span class="admin-perm-folder-icon"><MimeIcon folder :size="16" /></span>
                    <span class="share-tree-name">全部文件夹</span>
                    <span class="share-tree-count">{{ shares.length }}</span>
                    <svg v-if="shareFilterPrefix === 'all'" class="share-tree-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                  </button>
                </li>
                <li v-for="row in shareFilterTreeRows" :key="row.prefix" role="none">
                  <div class="share-tree-row" :style="{ paddingLeft: (row.depth * 18) + 'px' }">
                    <button v-if="row.hasChildren && !shareFilterSearch.trim()" type="button"
                      class="share-tree-exp" :aria-expanded="shareFilterExpanded[row.prefix] !== false"
                      :aria-label="(shareFilterExpanded[row.prefix] !== false ? '收起 ' : '展开 ') + row.name"
                      @click.stop="toggleShareFilterNode(row.prefix)">{{ shareFilterExpanded[row.prefix] !== false ? '▾' : '▸' }}</button>
                    <span v-else class="share-tree-exp-spacer" aria-hidden="true"></span>
                    <button type="button" class="share-tree-main" role="treeitem"
                      :aria-selected="shareFilterPrefix === row.prefix"
                      :class="{ on: shareFilterPrefix === row.prefix }"
                      :title="row.prefix"
                      @click="pickShareFilter(row.prefix)" @keydown="onShareTreeKeydown">
                      <span class="admin-perm-folder-icon"><MimeIcon folder :size="16" /></span>
                      <span class="share-tree-text">
                        <span class="share-tree-name">{{ row.name }}</span>
                        <span v-if="shareFilterSearch.trim()" class="share-tree-path">{{ row.prefix }}</span>
                      </span>
                      <span class="share-tree-count">{{ row.count }}</span>
                      <svg v-if="shareFilterPrefix === row.prefix" class="share-tree-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                    </button>
                  </div>
                </li>
              </ul>
              <div v-if="!shareFilterTreeRows.length" class="share-tree-empty">没有匹配的文件夹</div>
            </div>
          </div>
          <div class="share-filter-field share-filter-status">
            <span id="share-filter-status-label">状态</span>
            <div class="admin-select">
              <button type="button" class="admin-select-btn" aria-haspopup="listbox"
                :aria-expanded="openSelect === 'status'" aria-labelledby="share-filter-status-label"
                @click="toggleSelect('status')" @keydown="onSelectBtnKeydown('status', $event)">
                <span class="admin-select-btn-label">{{ selectLabel(shareStatusOptions, shareFilterStatus) }}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
              </button>
              <div v-if="openSelect === 'status'" class="admin-select-menu" role="listbox" aria-label="按状态筛选">
                <button v-for="o in shareStatusOptions" :key="o.value" type="button" role="option"
                  :aria-selected="shareFilterStatus === o.value"
                  :class="{ on: shareFilterStatus === o.value }"
                  @click="pickSelect('status', o.value)"
                  @keydown="onSelectMenuKeydown($event)">
                  <span>{{ o.label }}</span>
                  <svg v-if="shareFilterStatus === o.value" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                </button>
              </div>
            </div>
          </div>
          <span class="share-filter-count">{{ filteredShares.length }} / {{ shares.length }} 条</span>
          <button class="share-purge-btn" @click="purgeExpiredShares">清理已过期</button>
        </div>
        <div v-if="shareFilterOpen || openSelect" class="share-pop-backdrop"
          @click="shareFilterOpen = false; openSelect = ''"></div>
        <ul class="admin-list">
          <li v-for="s in filteredShares" :key="s.slug" class="share-row">
            <div class="share-card-head">
              <span class="share-kind-icon" aria-hidden="true">
                <MimeIcon v-if="shareIsFolder(s)" folder :size="30" />
                <MimeIcon v-else :name="s.prefix || ''" :content-type="s.contentType || ''" :size="30" />
              </span>
              <div class="share-card-titles">
                <div class="share-card-title" :title="s.prefix">{{ shareTitle(s) }}</div>
                <div class="share-card-path" :title="s.prefix">{{ shareParent(s) }}</div>
              </div>
              <span :class="'share-status-pill share-status-' + shareStatus(s)">{{ shareStatusText(s) }}</span>
            </div>
            <div class="share-card-meta">
              <code class="share-card-link" :title="shareLinkOf(s)">{{ shareLinkOf(s) }}</code>
              <span class="share-meta-item">{{ shareExpiryText(s) }}</span>
              <span class="share-meta-item">{{ shareCodeMetaText(s) }}</span>
              <span v-if="typeof s.shortlinkCount === 'number'" class="share-meta-item">短链 {{ s.shortlinkCount }} 条</span>
            </div>
            <div class="share-card-actions">
              <button class="share-btn-primary" @click="copyShareLink(s)">复制链接</button>
              <button v-if="shortenEnabled" class="share-btn" @click="copyShareShortLink(s)">复制短链</button>
              <button class="share-btn share-btn-ghost" :aria-expanded="!!shareExpanded[s.slug]" @click="toggleShareDetail(s)">{{ shareExpanded[s.slug] ? '收起管理' : '链接管理' }}</button>
              <span class="share-actions-spacer"></span>
              <span class="share-menu-wrap">
                <button class="share-btn share-btn-ghost" aria-haspopup="menu" :aria-expanded="shareMenuSlug === s.slug" @click.stop="toggleShareMenu(s)">更多</button>
                <span v-if="shareMenuSlug === s.slug" class="share-menu" role="menu">
                  <button role="menuitem" @click="shareMenuSlug = null; regenerateShare(s)">重新生成提取码</button>
                  <button v-if="s.enabled" role="menuitem" @click="shareMenuSlug = null; setShareEnabled(s, false)">停用分享</button>
                  <button v-else role="menuitem" @click="shareMenuSlug = null; setShareEnabled(s, true)">启用分享</button>
                  <button role="menuitem" class="share-menu-danger" @click="shareMenuSlug = null; deleteShare(s)">撤销分享</button>
                </span>
              </span>
            </div>
            <div v-if="shareExpanded[s.slug]" class="share-detail">
              <div class="share-detail-section">
                <h4>普通链接</h4>
                <div class="share-link-row">
                  <code class="share-link-code" :title="shareLinkOf(s)">{{ shareLinkOf(s) }}</code>
                  <button class="share-btn" @click="copyShareLink(s)">复制</button>
                </div>
              </div>
              <div class="share-detail-section share-code-section">
                <h4>提取码</h4>
                <template v-if="shareCodeEditing[s.slug] !== undefined">
                  <div class="share-code-edit-row">
                    <label class="admin-sr-only" :for="'share-code-input-' + s.slug">新提取码</label>
                    <input
                      :id="'share-code-input-' + s.slug"
                      class="share-code-input"
                      v-model="shareCodeEditing[s.slug]"
                      autocomplete="off"
                      maxlength="12"
                      placeholder="4-12 位字母数字"
                      :disabled="!!shareCodeBusy[s.slug]"
                      @keyup.enter="saveShareCode(s)"
                      @keyup.esc="cancelEditShareCode(s)" />
                    <button class="share-btn-primary" :disabled="!!shareCodeBusy[s.slug]" @click="saveShareCode(s)">{{ shareCodeBusy[s.slug] ? '保存中…' : '保存' }}</button>
                    <button class="share-btn share-btn-ghost" :disabled="!!shareCodeBusy[s.slug]" @click="cancelEditShareCode(s)">取消</button>
                  </div>
                  <div class="share-code-hint">4-12 位字母或数字。保存后旧提取码、旧带码链接立即失效，旧带码短链会自动删除。</div>
                  <div v-if="shareCodeError[s.slug]" class="admin-error" role="alert">{{ shareCodeError[s.slug] }}</div>
                </template>
                <template v-else-if="s.codeRequired && s.code">
                  <div class="share-code-row">
                    <code class="share-code-value" :aria-label="'当前提取码 ' + s.code">{{ shareCodeHidden[s.slug] ? '••••••' : s.code }}</code>
                    <button class="share-btn share-btn-ghost share-code-eye" :aria-label="shareCodeHidden[s.slug] ? '显示提取码' : '隐藏提取码'" :aria-pressed="!!shareCodeHidden[s.slug]" @click="toggleShareCodeVisible(s)">
                      <svg v-if="shareCodeHidden[s.slug]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>
                      <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.9 4.6A9.5 9.5 0 0 1 12 4.5c6.5 0 10 7.5 10 7.5a17.6 17.6 0 0 1-3.2 4M6.6 6.9A16.9 16.9 0 0 0 2 12s3.5 7.5 10 7.5c1.5 0 2.9-.4 4.1-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m3 3 18 18"/></svg>
                    </button>
                    <button class="share-btn" @click="copyShareCodeOnly(s)">复制提取码</button>
                    <button class="share-btn-primary" @click="copyShareCodeLinkFor(s)">复制带码链接</button>
                  </div>
                  <div class="share-code-subrow">
                    <button class="share-btn share-btn-ghost" @click="startEditShareCode(s)">编辑</button>
                    <button class="share-btn share-btn-ghost" :disabled="!!shareCodeBusy[s.slug]" @click="regenerateShare(s)">重新生成</button>
                    <button class="share-btn share-btn-ghost share-code-danger" :disabled="!!shareCodeBusy[s.slug]" @click="clearShareCode(s)">取消提取码</button>
                  </div>
                </template>
                <template v-else-if="s.codeRequired">
                  <div class="share-code-legacy">旧提取码尚未找回：有带码短链可一键找回；没有则设置新码后可见可编辑（旧码随即失效）。</div>
                  <div class="share-code-subrow">
                    <button class="share-btn-primary" :disabled="!!shareCodeBusy[s.slug]" @click="recoverShareCodes(s)">{{ shareCodeBusy[s.slug] ? '找回中…' : '从带码短链找回' }}</button>
                    <button class="share-btn" @click="startEditShareCode(s)">设置新提取码</button>
                    <button class="share-btn" :disabled="!!shareCodeBusy[s.slug]" @click="regenerateShare(s)">随机生成</button>
                    <button class="share-btn share-btn-ghost share-code-danger" :disabled="!!shareCodeBusy[s.slug]" @click="clearShareCode(s)">取消提取码</button>
                  </div>
                </template>
                <template v-else>
                  <div class="share-code-legacy">无提取码，打开链接即可访问。</div>
                  <div class="share-code-subrow">
                    <button class="share-btn-primary" @click="startEditShareCode(s)">设置提取码</button>
                    <button class="share-btn" :disabled="!!shareCodeBusy[s.slug]" @click="regenerateShare(s)">随机生成</button>
                  </div>
                </template>
              </div>
              <div v-if="shortenEnabled" class="share-detail-section">
                <h4>短链<span v-if="typeof s.shortlinkCount === 'number'">（{{ s.shortlinkCount }} 条）</span></h4>
                <div v-if="shareShortlinksLoading[s.slug]" class="admin-loading" role="status"><span class="admin-spinner" aria-hidden="true"></span>正在加载…</div>
                <div v-else-if="shareShortlinksError[s.slug]" class="admin-error">{{ shareShortlinksError[s.slug] }}</div>
                <ul v-else-if="shareShortlinksRows(s).length" class="admin-list">
                  <li v-for="r in shareShortlinksRows(s)" :key="r.shortCode" class="share-shortlink-row">
                    <span><code>{{ r.shortLink || r.shortCode }}</code></span>
                    <span class="share-type-pill">{{ shareShortlinkTypeText(r) }}</span>
                    <span>{{ shortlinkTimeText(r) }}</span>
                    <button v-if="r.shortLink" @click="copyShortlinkRow(r)">复制短链</button>
                    <button @click="deleteShortlinkRow(s, r)" class="admin-danger">删除短链</button>
                  </li>
                </ul>
                <div v-else class="admin-desc">尚未生成短链</div>
                <div class="share-code-subrow">
                  <button class="share-btn" @click="createPlainShortlink(s)">生成普通短链</button>
                  <button v-if="s.codeRequired && s.code" class="share-btn" @click="copyShareCodeShortLinkFor(s)">生成带码短链</button>
                </div>
              </div>
              <div v-else class="admin-desc">短链功能已关闭，去“短链”页签开启。</div>
            </div>
          </li>
        </ul>
        <div v-if="shareMenuSlug" class="share-menu-backdrop" @click="shareMenuSlug = null"></div>
        <div v-if="!shares.length && !shareError" class="admin-empty">暂无分享<br /><span>先在“受保护文件夹”页勾选文件夹，再回来新建分享。</span></div>
        <div v-else-if="shares.length && !filteredShares.length" class="admin-empty">没有符合条件的分享 <button @click="clearShareFilters">清除筛选</button></div>
      </section>

      <!-- 相册页 -->
      <section v-if="tab === 'albums'">
        <AlbumAdmin />
      </section>

      <!-- 统计排行页：文件与相册分区，下载含网页+WebDAV。 -->
      <section v-if="tab === 'stats'">
        <h2>统计排行</h2>
        <p class="stats-intro">多少人打开了分享、下载了什么、相册多少人看，都在这里。</p>
        <details class="admin-help"><summary>统计口径</summary><p>打开记在被分享的文件夹上，下载记在文件上（经分享下载的也记到该文件夹）；下载总数含网页下载与 WebDAV 下载（含 OpenList 挂载读取），排行里悬停下载数字可看拆分；没经过分享页的下载在路径后标「直链下载」。预览和播放不算下载，同一访客 10 分钟内重复下载或浏览只计一次。统计只存内部编号、日期与次数，不存提取码、链接、IP 与文件名；InsightFlare 与这里是同一批事件，不要相加。</p></details>
        <div class="admin-row stats-range" role="group" aria-label="统计范围">
          <button v-for="r in statsRanges" :key="r.id" class="stats-range-btn"
            :class="{ on: statsRange === r.id }" @click="setStatsRange(r.id)">{{ r.label }}</button>
          <label class="stats-sort-select"><span>排序</span>
            <select v-model="statsSort" aria-label="排序方式">
              <option value="downloads">下载（默认）</option>
              <option value="opens">打开次数</option>
            </select>
          </label>
          <button class="stats-refresh" :disabled="statsLoading" @click="loadStats">{{ statsLoading ? '刷新中…' : '刷新' }}</button>
        </div>
        <div v-if="statsError" class="admin-error">{{ statsError }} <button @click="loadStats">重试</button></div>
        <div v-else-if="statsLoading && !stats" class="admin-loading" role="status"><span class="admin-spinner" aria-hidden="true"></span>正在加载…</div>
        <div v-else-if="stats">
          <div class="admin-ov-grid stats-totals">
            <div class="admin-ov-card">
              <div class="admin-ov-num">{{ stats.totals.shares }}</div>
              <div class="admin-ov-label">创建分享</div>
              <div class="stats-total-note">本期新建的分享</div>
            </div>
            <div class="admin-ov-card">
              <div class="admin-ov-num">{{ stats.totals.opens }}</div>
              <div class="admin-ov-label">打开分享页</div>
              <div class="stats-total-note">访客打开分享</div>
            </div>
            <div class="admin-ov-card">
              <div class="admin-ov-num">{{ stats.totals.downloads + (stats.totals.davDownloads || 0) }}</div>
              <div class="admin-ov-label">下载</div>
              <div class="stats-total-note">网页 {{ stats.totals.downloads }} · WebDAV {{ stats.totals.davDownloads || 0 }}</div>
            </div>
          </div>
          <p class="stats-secondary">预览和播放不算下载 · 同一访客 10 分钟内重复只计一次 · WebDAV 含 OpenList 挂载读取</p>

          <div v-if="stats.series && stats.series.length" class="stats-trends">
            <div class="stats-trend stats-trend-file">
              <div class="stats-trend-head">
                <span class="stats-trend-title">文件趋势</span>
                <span class="stats-trend-legend"><i class="stats-dot stats-dot-opens"></i>打开<i class="stats-dot stats-dot-downloads"></i>下载</span>
              </div>
              <template v-if="statsFileTrendSeries.length">
                <p class="stats-trend-readout" aria-live="polite">{{ statsFileTrendText }}</p>
                <div class="stats-trend-chart" role="group" aria-label="文件趋势：打开与下载">
                  <button v-for="(d, idx) in statsFileTrendSeries" :key="d.day" type="button"
                    class="stats-trend-col"
                    :class="{ on: statsFileTrendActive && d.day === statsFileTrendActive.day,
                      'is-first': idx === 0,
                      'is-last': idx === statsFileTrendSeries.length - 1 }"
                    :aria-label="statsDayFull(d.day) + ' 打开 ' + d.opens + '，下载 ' + (d.downloads + (d.davDownloads || 0))"
                    :title="d.day + ' 打开 ' + d.opens + ' · 下载 ' + (d.downloads + (d.davDownloads || 0)) + '（网页 ' + d.downloads + ' · WebDAV ' + (d.davDownloads || 0) + '）'"
                    @mouseenter="statsTrendDay = d.day" @focus="statsTrendDay = d.day"
                    @click="statsTrendDay = d.day">
                    <span class="stats-trend-bars">
                      <span class="stats-trend-bar stats-bar-opens" :style="{ height: statsBarHeight(d.opens, statsFileTrendMax) }"></span>
                      <span class="stats-trend-bar stats-bar-downloads" :style="{ height: statsBarHeight(d.downloads + (d.davDownloads || 0), statsFileTrendMax) }"></span>
                    </span>
                    <span class="stats-trend-day">{{ statsDayLabel(d.day, idx, statsFileTrendSeries.length) }}</span>
                  </button>
                </div>
                <p v-if="statsFileTrendFolded" class="stats-trend-folded">只显示有数据的 {{ statsFileTrendSeries.length }} 天，前后共 {{ statsFileTrendFolded }} 天空白已折叠。</p>
              </template>
              <p v-else class="stats-trend-empty">这段时间还没有打开或下载。</p>
            </div>
            <div class="stats-trend stats-trend-album">
              <div class="stats-trend-head">
                <span class="stats-trend-title">相册浏览趋势</span>
                <span class="stats-trend-legend"><i class="stats-dot stats-dot-album"></i>相册浏览</span>
              </div>
              <template v-if="statsAlbumTrendSeries.length">
                <p class="stats-trend-readout" aria-live="polite">{{ statsAlbumTrendText }}</p>
                <div class="stats-trend-chart" role="group" aria-label="相册浏览趋势">
                  <button v-for="(d, idx) in statsAlbumTrendSeries" :key="d.day" type="button"
                    class="stats-trend-col"
                    :class="{ on: statsAlbumTrendActive && d.day === statsAlbumTrendActive.day,
                      'is-first': idx === 0,
                      'is-last': idx === statsAlbumTrendSeries.length - 1 }"
                    :aria-label="statsDayFull(d.day) + ' 相册浏览 ' + d.albumViews"
                    :title="d.day + ' 相册浏览 ' + d.albumViews"
                    @mouseenter="statsTrendDay = d.day" @focus="statsTrendDay = d.day"
                    @click="statsTrendDay = d.day">
                    <span class="stats-trend-bars">
                      <span class="stats-trend-bar stats-bar-album stats-bar-single" :style="{ height: statsBarHeight(d.albumViews, statsAlbumTrendMax) }"></span>
                    </span>
                    <span class="stats-trend-day">{{ statsDayLabel(d.day, idx, statsAlbumTrendSeries.length) }}</span>
                  </button>
                </div>
                <p v-if="statsAlbumTrendFolded" class="stats-trend-folded">只显示有数据的 {{ statsAlbumTrendSeries.length }} 天，前后共 {{ statsAlbumTrendFolded }} 天空白已折叠。</p>
              </template>
              <p v-else class="stats-trend-empty">这段时间还没有相册浏览。</p>
            </div>
          </div>

          <template v-if="statsFileRows.length">
            <div class="stats-rank-head">
              <span>文件排行 · 前15名</span>
              <span class="stats-rank-legend">{{ statsSortNote }}</span>
            </div>
            <div class="stats-table-wrap">
              <table class="stats-table stats-file-table">
                <thead>
                  <tr>
                    <th class="stats-rank">#</th>
                    <th>文件 / 文件夹</th>
                    <th class="stats-num"><button class="stats-sort" :class="{ on: statsSort === 'opens' }" @click="statsSort = 'opens'">打开{{ statsSort === 'opens' ? ' ↓' : '' }}</button></th>
                    <th class="stats-num"><button class="stats-sort" :class="{ on: statsSort === 'downloads' }" @click="statsSort = 'downloads'">下载{{ statsSort === 'downloads' ? ' ↓' : '' }}</button></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(r, i) in statsFileRows" :key="r.code"
                    @pointerenter="statsPreviewEnter(r, $event)"
                    @pointermove="statsPreviewMove($event)"
                    @pointerleave="statsPreviewLeave">
                    <td class="stats-rank" data-label="排名"><span class="stats-rank-num" :class="{ 'is-top': i < 3 }">{{ i + 1 }}</span></td>
                    <td class="stats-name" data-label="文件 / 文件夹">
                      <button v-if="statsPreviewSrc(r)" type="button"
                        class="stats-kind-icon stats-preview-btn"
                        :aria-label="'预览 ' + (r.name || '')"
                        @click.stop="statsPreviewToggle(r, $event)">
                        <MimeIcon :name="r.name || r.key || ''" :content-type="statsContentType(r)" :size="22" />
                      </button>
                      <span v-else class="stats-kind-icon" aria-hidden="true">
                        <MimeIcon v-if="r.kind === 'folder'" folder :size="22" />
                        <MimeIcon v-else :name="r.name || r.key || ''" :content-type="statsContentType(r)" :size="22" />
                      </span>
                      <span class="stats-name-text">
                        <span class="stats-file-name" :title="r.name || r.key || ''">{{ r.name || '（已删除）' }}</span>
                        <span v-if="statsPathLine(r) || statsDirectNote(r)" class="stats-path" :title="r.key || ''">{{ statsPathLine(r) }}<span v-if="statsDirectNote(r)" class="stats-direct-note">{{ statsPathLine(r) ? ' · ' : '' }}{{ statsDirectNote(r) }}</span></span>
                      </span>
                    </td>
                    <td class="stats-num" :class="{ 'stats-is-zero': !r.opens }" data-label="打开">{{ statsNumText(r.opens) }}</td>
                    <td class="stats-num stats-downloads" :class="{ 'stats-is-zero': !statsTotalDownloads(r) }" data-label="下载"
                      :title="statsTotalDownloads(r) ? '网页 ' + r.downloads + ' · WebDAV ' + (r.davDownloads || 0) : ''">{{ statsNumText(statsTotalDownloads(r)) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <template v-if="statsAlbumRows.length">
            <div class="stats-rank-head stats-album-head">
              <span>相册排行 · 前15名</span>
              <span class="stats-rank-legend">本期相册浏览共 {{ stats.totals.albumViews || 0 }} 次</span>
            </div>
            <div class="stats-table-wrap">
              <table class="stats-table stats-album-table">
                <thead>
                  <tr>
                    <th class="stats-rank">#</th>
                    <th>相册文件夹</th>
                    <th class="stats-num">打开</th>
                    <th class="stats-num">下载</th>
                    <th class="stats-num">相册浏览 ↓</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(r, i) in statsAlbumRows" :key="r.code">
                    <td class="stats-rank" data-label="排名"><span class="stats-rank-num" :class="{ 'is-top': i < 3 }">{{ i + 1 }}</span></td>
                    <td class="stats-name" data-label="相册文件夹">
                      <span class="stats-kind-icon" aria-hidden="true">
                        <MimeIcon folder :size="22" />
                      </span>
                      <span class="stats-name-text">
                        <span class="stats-file-name" :title="r.name || r.key || ''">{{ r.name || '（已删除）' }}</span>
                        <span v-if="statsPathLine(r)" class="stats-path" :title="r.key || ''">{{ statsPathLine(r) }}</span>
                      </span>
                    </td>
                    <td class="stats-num" :class="{ 'stats-is-zero': !r.opens }" data-label="打开">{{ statsNumText(r.opens) }}</td>
                    <td class="stats-num stats-downloads" :class="{ 'stats-is-zero': !statsTotalDownloads(r) }" data-label="下载"
                      :title="statsTotalDownloads(r) ? '网页 ' + r.downloads + ' · WebDAV ' + (r.davDownloads || 0) : ''">{{ statsNumText(statsTotalDownloads(r)) }}</td>
                    <td class="stats-num stats-album-views" data-label="相册浏览">{{ r.albumViews || 0 }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <div v-if="!stats.rows.length" class="admin-empty">这个范围内还没有统计数据<br /><span>创建分享、访客打开分享页或下载文件后，这里会出现排行。</span></div>
        </div>
      </section>

      <!-- WebDAV 页 -->
      <section v-if="tab === 'dav'">
        <h2>WebDAV</h2>
        <div v-if="davError" class="admin-error">{{ davError }}</div>
        <div v-if="davOk" class="admin-ok">{{ davOk }}</div>
        <div class="admin-row">
          <label class="switch-row">
            <span class="switch-label">启用 WebDAV</span>
            <span class="switch">
              <input type="checkbox" v-model="davEnabled" @change="saveDav" :disabled="davSwitchBusy || davEnabled === null" />
              <span class="switch-track"><span class="switch-thumb"></span></span>
            </span>
            <span class="switch-hint">{{ davSwitchBusy ? '保存中…' : (davEnabled ? '已开启' : '已关闭') }}</span>
          </label>
        </div>
        <div v-if="davEnabled === false" class="admin-desc">WebDAV 功能已关闭：DAV 接口会拒绝全部请求，客户端将无法连接。重新打开上方开关即可恢复。</div>
        <div v-if="davEnabled">
        <div class="admin-box">
          <div>WebDAV 地址：<code>{{ davAddr }}</code>
            <button @click="copyDavAddr">复制</button>
          </div>
          <div v-if="davCopyOk" class="admin-ok">{{ davCopyOk }}</div>
        </div>
        <details class="admin-box admin-help-box">
          <summary>接入指引</summary>
          <p>Finder：前往 → 连接服务器，输入上方 WebDAV 地址，按提示输入账号密码。</p>
          <p>Windows：文件资源管理器 → 映射网络驱动器，文件夹填上方 WebDAV 地址，勾选“使用其他凭据连接”。</p>
          <p>rclone 配置示例（请把占位符换成你自己的账号）：</p>
          <pre>[pan]
type = webdav
url = {{ davAddr }}
vendor = other
user = &lt;你的账号&gt;
pass = &lt;你的密码&gt;</pre>
          <p>每账号的 DAV 开关在“账号”页里单独设置。</p>
        </details>
        </div>
      </section>

      <!-- 短链页 -->
      <section v-if="tab === 'shorten'">
        <h2>短链</h2>
        <details class="admin-help"><summary>说明</summary><p>复制短链用的短链服务配置。保存后立即生效，不用重部署；Token 只在服务端用，保存后不会再显示。Token 以 Sink 的密钥为准，保存时会自动去掉首尾空白。后台没配齐时沿用部署环境变量。</p></details>
        <div class="admin-row">
          <label class="switch-row">
            <span class="switch-label">启用短链功能</span>
            <span class="switch">
              <input type="checkbox" v-model="shortenEnabled" @change="saveShortenEnabled" :disabled="shortenSwitchBusy" />
              <span class="switch-track"><span class="switch-thumb"></span></span>
            </span>
            <span class="switch-hint">{{ shortenSwitchBusy ? '保存中…' : (shortenEnabled ? '已开启' : '已关闭') }}</span>
          </label>
        </div>
        <div v-if="!shortenEnabled" class="admin-desc">短链功能已关闭：前台与本后台不再显示任何短链入口，短链接口也会拒绝请求。重新勾选上方开关即可恢复。</div>
        <div v-if="shortenEnabled">
        <div
          v-if="shortenCorrupted"
          class="admin-warn">后台配置损坏：已存的值不合法，已按未配置处理，请重新保存正确的地址和 Token。</div>
        <div v-if="shortenError" class="admin-error">{{ shortenError }}</div>
        <div v-if="shortenOk" class="admin-ok">{{ shortenOk }}</div>
        <div class="admin-row">
          <span>当前生效来源：{{ shortenSourceText }}</span>
        </div>
        <div class="admin-row">
          <label for="admin-shorten-url">服务地址</label>
          <input
            id="admin-shorten-url"
            v-model="shortenBaseUrl"
            autocomplete="url"
            placeholder="https://your-shortlink-service.example" />
        </div>
        <div class="admin-row">
          <label for="admin-shorten-token">Token</label>
          <input
            id="admin-shorten-token"
            v-model="shortenToken"
            type="password"
            autocomplete="off"
            :placeholder="shortenHasToken ? '已配置，留空不改' : '未配置，必填'" />
        </div>
        <div class="admin-row">
          <button @click="saveShorten" class="admin-btn-primary">保存</button>
        </div>
        </div>
      </section>

      <!-- 账号页 -->
      <section v-if="tab === 'accounts'">
        <h2>账号</h2>
        <div v-if="acctError" class="admin-error">{{ acctError }}</div>
        <div v-if="acctOk" class="admin-ok">{{ acctOk }}</div>
        <div class="admin-box">
          <h3>修改我的密码</h3>
          <p class="admin-desc">当前登录：{{ user || "—" }}</p>
          <details class="admin-help"><summary>说明</summary><p>已在账号库里的账号直接改库；部署口令账号首次设置时，会在库里为该账号建管理员行，此后登录口令以库里为准、原部署口令对该账号不再生效。当前登录会话不受影响。</p></details>
          <div class="admin-row">
            <label class="admin-sr-only" for="admin-my-new-pass">新密码</label>
            <input
              id="admin-my-new-pass"
              v-model="myNewPass"
              type="password"
              autocomplete="new-password"
              placeholder="新密码" />
            <label class="admin-sr-only" for="admin-my-new-pass2">确认新密码</label>
            <input
              id="admin-my-new-pass2"
              v-model="myNewPass2"
              type="password"
              autocomplete="new-password"
              placeholder="确认新密码" />
            <button @click="changeMyPassword" class="admin-btn-primary">保存新密码</button>
          </div>
        </div>
        <ul class="admin-list">
          <li v-for="u in users" :key="u.user" class="admin-user-row">
            <strong :title="u.user">{{ u.user }}</strong>
            <label>角色
              <select v-model="u.role" :aria-label="'角色：' + u.user">
                <option value="admin">管理员</option>
                <option value="user">普通账号</option>
              </select>
            </label>
            <label class="admin-check-inline"><input type="checkbox" v-model="u.enabled" :aria-label="'启用：' + u.user" /> 启用</label>
            <label class="admin-check-inline"><input type="checkbox" v-model="u.davEnabled" :aria-label="'WebDAV：' + u.user" /> WebDAV</label>
            <label class="admin-sr-only" :for="'admin-pass-' + u.user">新密码（留空不改）</label>
            <input
              :id="'admin-pass-' + u.user"
              v-model="u._newPass"
              type="password"
              autocomplete="new-password"
              :aria-label="'新密码（留空不改）：' + u.user"
              placeholder="新密码（留空不改）" />
            <button @click="saveUser(u)">保存</button>
            <button @click="deleteUser(u.user)" class="admin-danger">删除</button>
          </li>
        </ul>
        <div class="admin-box">
          <h3>新建账号</h3>
          <div class="admin-row">
            <label class="admin-sr-only" for="admin-new-acct-user">账号</label>
            <input id="admin-new-acct-user" v-model="newAcct.user" autocomplete="off" placeholder="账号" />
            <label class="admin-sr-only" for="admin-new-acct-pass">密码</label>
            <input
              id="admin-new-acct-pass"
              v-model="newAcct.password"
              type="password"
              autocomplete="new-password"
              placeholder="密码" />
            <label class="admin-sr-only" for="admin-new-acct-role">角色</label>
            <select id="admin-new-acct-role" v-model="newAcct.role" aria-label="角色">
              <option value="user">普通账号</option>
              <option value="admin">管理员</option>
            </select>
            <label class="admin-check-inline"><input type="checkbox" v-model="newAcct.davEnabled" aria-label="WebDAV" /> WebDAV</label>
            <button @click="createUser" class="admin-btn-primary">新建</button>
          </div>
        </div>
      </section>

      <!-- 权限页：账号为中心的权限面板（2026-12-25 重设计） -->
      <section v-if="tab === 'permissions'">
        <h2>权限</h2>
        <div v-if="permError" class="admin-error" role="alert">{{ permError }}</div>
        <div v-if="permOk" class="admin-ok" role="status">{{ permOk }}</div>

        <div class="admin-perm-topbar">
          <p class="admin-perm-stats" aria-label="权限概览">
            <span><strong>{{ permStats.accounts }}</strong> 账号</span>
            <span class="admin-perm-dot" aria-hidden="true">·</span>
            <span><strong>{{ permStats.rules }}</strong> 权限规则</span>
            <span class="admin-perm-dot" aria-hidden="true">·</span>
            <span><strong>{{ permStats.protected }}</strong> 受保护文件夹</span>
          </p>
          <div class="admin-perm-toolbar">
          <label class="admin-sr-only" for="admin-perm-search">搜索账号或文件夹</label>
          <input id="admin-perm-search" type="text" v-model="permSearch" placeholder="搜索账号或文件夹" />
          <label class="admin-sr-only" for="admin-perm-filter">按账号筛选</label>
          <select id="admin-perm-filter" v-model="permFilterUser" aria-label="按账号筛选">
            <option value="">全部账号</option>
            <option v-for="u in permUserOptions" :key="u" :value="u">{{ u }}</option>
          </select>
          </div>
        </div>

        <div v-if="permLoading" class="admin-loading" role="status"><span class="admin-spinner" aria-hidden="true"></span>正在加载…</div>
        <div v-else-if="!permGroups.length && !permError" class="admin-empty">
          还没有任何权限规则<br />
          <span>在下方选账号、勾选文件夹，即可批量授权。</span>
        </div>
        <div v-else-if="!permFilteredGroups.length" class="admin-empty">
          没有匹配的规则<br />
          <button @click="permSearch = ''; permFilterUser = ''">清除搜索与筛选</button>
        </div>

        <div v-for="g in permFilteredGroups" :key="g.user" class="admin-perm-card" :class="{ 'is-collapsed': isPermCollapsed(g) }">
          <div class="admin-perm-card-head">
            <button
              type="button"
              class="admin-perm-collapse"
              :aria-expanded="!isPermCollapsed(g)"
              :aria-label="(isPermCollapsed(g) ? '展开' : '折叠') + '账号 ' + g.user + ' 的权限'"
              @click="togglePermCollapsed(g)">
              <svg class="admin-perm-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
              <span class="admin-perm-avatar" aria-hidden="true">{{ g.user.slice(0, 1).toUpperCase() }}</span>
              <strong class="admin-perm-user" :title="g.user">{{ g.user }}</strong>
              <span class="admin-perm-role" :class="g.role === 'admin' ? 'is-admin' : ''">{{ g.role === 'admin' ? '管理员' : '普通账号' }}</span>
              <span v-if="g.enabled === false" class="admin-perm-role is-off">已停用</span>
              <span class="admin-perm-count">{{ g.role === 'admin' ? '全部文件夹' : g.rules.length + ' 条规则' }}</span>
            </button>
            <button class="admin-perm-eye" @click="openPermPreview(g.user)" :aria-label="'以 ' + g.user + ' 的视角预览可见目录'">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
              <span>视角预览</span>
            </button>
          </div>
          <div class="admin-perm-card-body" :aria-hidden="isPermCollapsed(g) ? 'true' : undefined">
           <div class="admin-perm-card-inner">
          <p v-if="g.role === 'admin'" class="admin-perm-note">管理员不受规则限制，可访问全部文件夹。</p>
          <p v-else-if="!g.rules.length" class="admin-perm-note">暂无规则：只能看到未受保护的文件夹。</p>
          <ul v-else class="admin-perm-rules">
            <li v-for="r in g.rules" :key="r.user + '|' + r.prefix" class="admin-perm-rule">
              <span class="admin-perm-folder-icon"><MimeIcon folder :size="15" /></span>
              <button class="admin-perm-path" :title="r.prefix" @click="jumpToFolder(r.prefix)">{{ r.prefix }}</button>
              <button
                class="admin-perm-badge"
                :class="'is-' + r.access"
                :disabled="permBusy === r.user + '|' + r.prefix"
                :aria-label="r.prefix + ' 当前' + accessText(r.access) + '，点击切换为' + accessText(r.access === 'write' ? 'read' : 'write')"
                :title="'点击切换为' + accessText(r.access === 'write' ? 'read' : 'write')"
                @click="toggleRuleAccess(r)">{{ accessText(r.access) }}<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>
              <button class="admin-perm-del" @click="deleteRule(r)" :aria-label="'删除 ' + r.user + ' 对 ' + r.prefix + ' 的规则'">删除</button>
            </li>
          </ul>
           </div>
          </div>
        </div>

        <div class="admin-box admin-perm-add">
          <h3>新增规则</h3>
          <div class="admin-perm-steps">
            <div class="admin-perm-step">
              <span class="admin-perm-step-no">1</span>
              <label for="admin-rule-user">选账号</label>
              <select id="admin-rule-user" v-model="newRule.user" aria-label="账号">
                <option disabled value="">请选择账号</option>
                <option v-for="u in permUserOptions" :key="u" :value="u">{{ u }}</option>
              </select>
            </div>
            <div class="admin-perm-step">
              <span class="admin-perm-step-no">2</span>
              <span class="admin-perm-step-label">选文件夹（可多选）</span>
              <button @click="openPicker('rule')" :disabled="!newRule.user">{{ newRule.user ? '选择文件夹' : '先选账号' }}</button>
              <span v-if="newRule.prefixes.length" class="admin-perm-picked">已选 {{ newRule.prefixes.length }} 个</span>
              <span v-else class="admin-perm-step-hint">{{ newRule.user ? '可多选，一次批量授权' : '选好账号后勾选文件夹' }}</span>
            </div>
            <div class="admin-perm-step">
              <span class="admin-perm-step-no">3</span>
              <label for="admin-rule-access">选权限</label>
              <select id="admin-rule-access" class="admin-perm-access-select" v-model="newRule.access" aria-label="权限">
                <option value="read">只读</option>
                <option value="write">可写</option>
              </select>
              <span class="admin-perm-step-hint">{{ newRule.access === 'write' ? '可上传、改名和删除' : '可浏览和下载，不能改动' }}</span>
            </div>
          </div>
          <div v-if="newRule.prefixes.length" class="admin-perm-picked-list">
            <span v-for="f in newRule.prefixes" :key="f" class="admin-perm-chip">
              {{ f }}
              <button @click="removeNewRuleFolder(f)" :aria-label="'移除 ' + f">×</button>
            </span>
          </div>
          <div class="admin-perm-add-foot">
            <span class="admin-perm-summary">{{ newRuleSummary }}</span>
            <button @click="createRules" class="admin-btn-primary" :disabled="!newRule.user || !newRule.prefixes.length || permCreating">
              {{ permCreating ? '新增中…' : '新增' + (newRule.prefixes.length > 1 ? ' ' + newRule.prefixes.length + ' 条规则' : '规则') }}
            </button>
          </div>
          <ul v-if="permBatchResults.length" class="admin-perm-batch">
            <li v-for="(r, i) in permBatchResults" :key="i" :class="'is-' + r.status">
              {{ r.prefix }} — {{ r.status === 'added' ? '已新增（' + accessText(r.access) + '）' : r.status === 'skipped' ? '已跳过' + (r.reason === 'exists' ? '：已有规则（' + accessText(r.access) + '）' : '：重复选择') : '无效路径，未新增' }}
            </li>
          </ul>
        </div>

        <div v-if="permAudit.length" class="admin-box admin-perm-audit">
          <h3>变更记录</h3>
          <ul class="admin-perm-timeline">
            <li v-for="(a, i) in (permAuditExpanded ? permAudit : permAudit.slice(0, 8))" :key="i" class="admin-perm-timeline-item">
              <span class="admin-perm-timeline-dot" :class="'is-' + a.action" aria-hidden="true"></span>
              <span class="admin-perm-audit-time">{{ formatAuditTime(a.ts) }}</span>
              <span class="admin-perm-audit-main"><strong>{{ a.actor }}</strong> {{ permAuditActionText(a) }} <strong>{{ a.user }}</strong> 对 <code>{{ a.prefix }}</code> 的规则<span v-if="permAuditDetailText(a)" class="admin-perm-audit-detail">{{ permAuditDetailText(a) }}</span></span>
            </li>
          </ul>
          <button v-if="permAudit.length > 8" @click="permAuditExpanded = !permAuditExpanded">
            {{ permAuditExpanded ? '收起' : '查看全部 ' + permAudit.length + ' 条' }}
          </button>
        </div>
      </section>

      <section v-if="tab === 'skin'">
        <h2>主题皮肤</h2>
        <p class="admin-desc">全站设置，点一下立即换装。</p>
        <div v-if="skinError" class="admin-error">{{ skinError }}</div>
        <div v-if="skinOk" class="admin-ok">{{ skinOk }}</div>
        <div class="admin-skin-cards">
          <div class="admin-skin-card" :class="{ on: skinLocal === 'original' }">
            <h3>原始主题</h3>
            <p>浅色清新语言：青色点缀、半透明面板、圆润字体。</p>
            <span v-if="skinLocal === 'original'" class="admin-skin-current">当前</span>
            <button v-else :disabled="skinSaving" @click="saveSkin('original')" class="admin-btn-primary">设为当前</button>
          </div>
          <div class="admin-skin-card" :class="{ on: skinLocal === 'starship' }">
            <h3>星际航行者</h3>
            <p>深空渐变、星云行星、玻璃拟态，科幻舰桥风。</p>
            <span v-if="skinLocal === 'starship'" class="admin-skin-current">当前</span>
            <button v-else :disabled="skinSaving" @click="saveSkin('starship')" class="admin-btn-primary">设为当前</button>
          </div>
        </div>
      </section>

      <section v-if="tab === 'limits'">
        <h2>上传限制</h2>
        <details class="admin-help"><summary>说明</summary><p>防恶意上传的额度：单文件上限、每身份每日量、存储总量、过期时间。总量填 0 表示不限量，过期填 0 表示永不过期；其余两项必须大于 0。过期文件在每次上传时顺带清理（每次最多 50 条），总量上限是硬兜底，即使清理延迟也不会冲爆额度。</p></details>
        <div v-if="limitError" class="admin-error">{{ limitError }}</div>
        <div v-if="limitOk" class="admin-ok">{{ limitOk }}</div>
        <div class="admin-limit-grid">
          <div class="admin-limit-card">
            <label class="admin-limit-label" for="admin-limit-max">单文件上限</label>
            <div class="admin-limit-field">
              <input id="admin-limit-max" v-model.number="limitMaxFile" aria-label="单文件上限" type="number" min="1" />
              <span class="admin-limit-unit">MB</span>
            </div>
            <div class="admin-limit-hint">必须大于 0</div>
          </div>
          <div class="admin-limit-card">
            <label class="admin-limit-label" for="admin-limit-daily">每身份每日量</label>
            <div class="admin-limit-field">
              <input id="admin-limit-daily" v-model.number="limitDaily" aria-label="每身份每日量" type="number" min="1" />
              <span class="admin-limit-unit">MB</span>
            </div>
            <div class="admin-limit-hint">必须大于 0</div>
          </div>
          <div class="admin-limit-card">
            <label class="admin-limit-label" for="admin-limit-total">存储总量</label>
            <div class="admin-limit-field">
              <input id="admin-limit-total" v-model.number="limitTotal" aria-label="存储总量" type="number" min="0" />
              <span class="admin-limit-unit">MB</span>
            </div>
            <div class="admin-limit-hint">0 = 不限量</div>
          </div>
          <div class="admin-limit-card">
            <label class="admin-limit-label" for="admin-limit-expiry">过期时间</label>
            <div class="admin-limit-field">
              <input id="admin-limit-expiry" v-model.number="limitExpiry" aria-label="过期时间" type="number" min="0" />
              <span class="admin-limit-unit">小时</span>
            </div>
            <div class="admin-limit-hint">0 = 永不过期</div>
          </div>
        </div>
        <div class="admin-row">
          <button @click="saveLimits" class="admin-btn-primary">保存</button>
        </div>
      </section>

          <!-- 挂载页 -->
          <section v-if="tab === 'mounts'">
            <h2>挂载</h2>
            <details class="admin-help"><summary>说明</summary><p>第三方网盘挂载的 OAuth 配置存在这里。配好后，前台「添加挂载」里才会出现对应的入口；停用后入口消失，已绑的挂载不受影响。Client Secret 只保存在服务端，保存时留空表示不改。</p></details>
            <div v-if="mountError" class="admin-error">{{ mountError }}</div>
            <div v-if="mountOk" class="admin-ok">{{ mountOk }}</div>
            <div class="admin-box">
              <h3>Google Drive</h3>
              <details class="admin-help"><summary>说明</summary><p>用 Google OAuth2 连接，只读。重定向 URI 须与 Google Cloud Console 里填的一致（本站同源，含尾部斜杠）。</p></details>
              <div class="admin-row">
                <label class="admin-check-inline" for="admin-mount-google-enabled"><input id="admin-mount-google-enabled" type="checkbox" v-model="mountGoogle.enabled" /> 启用</label>
                <span class="admin-desc">关掉后前台不再显示 Google Drive 入口</span>
              </div>
              <div class="admin-row">
                <label class="admin-field-label" for="admin-mount-client-id">Client ID</label>
                <input id="admin-mount-client-id" v-model="mountGoogle.clientId" autocomplete="off" placeholder="xxx.apps.googleusercontent.com" />
              </div>
              <div class="admin-row">
                <label class="admin-field-label" for="admin-mount-client-secret">Client Secret</label>
                <input id="admin-mount-client-secret" v-model="mountGoogle.clientSecret" type="password" autocomplete="off" placeholder="留空表示不改" />
                <span v-if="mountGoogle.hasSecret" class="admin-desc">已配置</span>
              </div>
              <div class="admin-row">
                <label class="admin-field-label" for="admin-mount-redirect">重定向 URI</label>
                <input id="admin-mount-redirect" v-model="mountGoogle.redirectUri" autocomplete="url" placeholder="https://pan.nesive.com/" />
              </div>
              <div class="admin-row">
                <span class="admin-field-label">作用域</span>
                <span class="admin-scope" title="只读：授权时固定请求此作用域">{{ mountGoogle.scopes.length ? mountGoogle.scopes.join(', ') : 'https://www.googleapis.com/auth/drive.readonly（默认只读）' }}</span>
              </div>
              <div class="admin-row">
                <button @click="saveMount('google-drive')" class="admin-btn-primary" :disabled="mountSaving">{{ mountSaving ? '保存中…' : '保存' }}</button>
              </div>
            </div>
            <div class="admin-box">
              <h3>OneDrive <span class="admin-coming">即将推出</span></h3>
              
            </div>
            <div class="admin-box">
              <h3>Dropbox <span class="admin-coming">即将推出</span></h3>
              
            </div>
          </section>
        </main>
      </div>
    </div>
    <!-- 操作反馈悬浮提示：必须是 .admin-page 的直接子元素。
         不能放在 .admin-console 里——它带 backdrop-filter，会让
         position:fixed 相对它定位、随页面滚动（2026-11-17 实测）。
         放这里才能真正固定在视口顶部，文件列表再长也看得见。 -->
    <div v-if="view === 'console' && (actionError || actionOk)" class="admin-toast" :class="actionError ? 'admin-toast-error' : 'admin-toast-ok'" role="alert">
      <span>{{ actionError || actionOk }}</span>
      <button class="admin-toast-close" @click="actionError = ''; actionOk = ''" aria-label="关闭">×</button>
    </div>
    <!-- 文件夹选择器：受保护增加、分享、规则、移动四处共用，单选，确认才写回 -->
    <div
      v-if="pickerOpen"
      class="admin-picker-backdrop"
      @click.self="closePicker">
      <div class="admin-picker" role="dialog" aria-modal="true" aria-label="选择文件夹">
        <h3>选择文件夹</h3>
        <p
          v-if="pickerTarget === 'move'"
          class="admin-desc">选择移动目标文件夹，或选根目录。</p>
        <p
          v-else-if="pickerTarget === 'rule'"
          class="admin-desc">可勾选多个文件夹，一次给「{{ newRule.user }}」批量授权。已有规则的文件夹已标记，不会重复新增。</p>
        <div v-if="!pickerRootLoading && !pickerRootError" class="admin-picker-tools">
          <label class="admin-sr-only" for="admin-picker-search">搜索文件夹</label>
          <input id="admin-picker-search" type="text" v-model="pickerSearch" placeholder="搜索文件夹" />
          <template v-if="pickerTarget === 'rule'">
            <button type="button" @click="pickerSelectAllVisible">全选</button>
            <button type="button" :disabled="!pickerMulti.length" @click="pickerMulti = []">清空</button>
          </template>
        </div>
        <div v-if="pickerRootLoading" class="admin-loading" role="status"><span class="admin-spinner" aria-hidden="true"></span>正在加载…</div>
        <div v-else-if="pickerRootError" class="admin-error">{{ pickerRootError }} <button @click="loadPickerRoot">重试</button></div>
        <ul v-else class="admin-list">
          <li
            v-if="pickerTarget === 'move'"
            class="admin-picker-row"
            :class="{ 'admin-picker-selected': pickerSelected === '' }"
            @click="pickerSelected = ''">
            <span class="admin-perm-folder-icon"><MimeIcon folder :size="14" /></span>
            <span class="admin-name">根目录（/）</span>
          </li>
          <li v-for="row in pickerVisibleRows" :key="row.key">
            <template v-if="row.kind === 'folder'">
              <div class="admin-tree-row admin-picker-row" :class="{ 'admin-picker-selected': pickerTarget === 'rule' ? pickerMulti.includes(row.prefix) : pickerSelected === row.prefix, 'admin-picker-hasrule': pickerTarget === 'rule' && !!permExistingAccess(row.prefix) }" :style="{ paddingLeft: (row.depth * 16) + 'px' }" @click="pickerRowClick(row)">
                <button class="admin-tree-exp" :disabled="!!pickerLoading[row.prefix]" @click.stop="togglePickerNode(row)">{{ pickerExpanded[row.prefix] ? "▾" : "▸" }}</button>
                <input
                  v-if="pickerTarget === 'rule'"
                  type="checkbox"
                  class="admin-picker-check"
                  :checked="pickerMulti.includes(row.prefix)"
                  :disabled="!!permExistingAccess(row.prefix)"
                  :aria-label="'选择 ' + row.prefix"
                  @click.stop="togglePickerMulti(row.prefix)" />
                <span class="admin-perm-folder-icon"><MimeIcon folder :size="14" /></span>
                <span
                  class="admin-name" :title="folderDisplayName(row.prefix)">{{ folderDisplayName(row.prefix) }}</span>
                <span v-if="pickerTarget === 'rule' && permExistingAccess(row.prefix)" class="admin-perm-badge is-existing">已有规则 · {{ accessText(permExistingAccess(row.prefix)) }}</span>
              </div>
              <div v-if="pickerLoading[row.prefix]" class="admin-tree-status" :style="{ paddingLeft: (row.depth * 16 + 32) + 'px' }">正在加载…</div>
              <div v-if="pickerFailed.includes(row.prefix)" class="admin-tree-status" :style="{ paddingLeft: (row.depth * 16 + 32) + 'px' }">加载失败，点击 ▸ 重试</div>
            </template>
            <div
              v-else
              class="admin-tree-empty"
              :style="{ paddingLeft: (row.depth * 16 + 32) + 'px' }">空文件夹</div>
          </li>
        </ul>
        <div v-if="!pickerRootLoading && !pickerRootError && !pickerVisibleRows.length && pickerTarget !== 'move'" class="admin-empty">{{ pickerSearch ? '没有匹配的文件夹' : '暂无文件夹' }}</div>
        <div class="admin-row">
          <span v-if="pickerTarget === 'rule'">已选 {{ pickerMulti.length }} 个文件夹</span>
          <span v-else>已选：{{ pickerTarget === 'move' && pickerSelected === '' ? '根目录（/）' : (pickerSelected || '未选择') }}</span>
          <button
            @click="confirmPicker"
            :disabled="pickerTarget === 'rule' ? !pickerMulti.length : (pickerTarget !== 'move' && !pickerSelected)"
            class="admin-btn-primary">确认{{ pickerTarget === 'rule' && pickerMulti.length ? '（' + pickerMulti.length + ' 个）' : '' }}</button>
          <button @click="closePicker">取消</button>
        </div>
      </div>
    </div>
    <!-- 手动复制兜底框：剪贴板两种写法都失败时用（替代 window.prompt，
         prompt 在微信等内置浏览器里常被屏蔽、点完无反应）。 -->
    <div
      v-if="showManualCopy"
      class="admin-picker-backdrop"
      @click.self="closeManualCopy">
      <div class="admin-picker" role="dialog" aria-modal="true" :aria-label="manualCopyTitle">
        <h3>{{ manualCopyTitle }}</h3>
        <label class="admin-sr-only" for="admin-manual-copy">手动复制地址</label>
        <input
          id="admin-manual-copy"
          ref="manualCopyInput"
          :value="manualCopyText"
          readonly
          class="manual-copy-input"
          @focus="$event.target.select()"
          @click="$event.target.select()" />
        <p class="admin-desc">长按 / 右键可手动复制上面整段地址。</p>
        <div class="admin-row">
          <button @click="closeManualCopy" class="admin-btn-primary">关闭</button>
        </div>
      </div>
    </div>
    <!-- 删除文件夹确认框：自定义弹窗替代原生 window.confirm。
         原生确认框在各浏览器长相不一、且无法展示对象数与关联项，
         改为与手动复制框同款的 admin-picker 弹窗；点遮罩或取消关闭。 -->
    <div
      v-if="deleteConfirm"
      class="admin-picker-backdrop"
      @click.self="closeDeleteConfirm">
      <div class="admin-picker admin-delete-confirm" role="alertdialog" aria-modal="true" aria-label="删除文件夹">
        <div class="admin-delete-confirm-head">
          <span class="admin-delete-confirm-icon">!</span>
          <h3>删除文件夹</h3>
        </div>
        <p class="admin-delete-confirm-name" :title="deleteConfirm.name">{{ deleteConfirm.name }}</p>
        <p class="admin-delete-confirm-desc">
          其中包含 {{ deleteConfirm.info.count }} 个对象<span v-if="deleteConfirm.info.truncated">（仅统计前 1000 个）</span>，删除后 10 秒内可撤销。
        </p>
        <ul
          v-if="deleteConfirm.info.shares || deleteConfirm.info.permissions || deleteConfirm.info.protected"
          class="admin-delete-confirm-list">
          <li v-if="deleteConfirm.info.shares">关联的分享 {{ deleteConfirm.info.shares }} 个将被一并删除（含短链撤销）。</li>
          <li v-if="deleteConfirm.info.permissions">关联的权限规则 {{ deleteConfirm.info.permissions }} 条将被一并删除。</li>
          <li v-if="deleteConfirm.info.protected">其中 {{ deleteConfirm.info.protected }} 个子文件夹的保护将被一并解除。</li>
        </ul>
        <div class="admin-row admin-delete-confirm-actions">
          <button @click="closeDeleteConfirm">取消</button>
          <button
            @click="confirmDeleteFolder"
            :disabled="deleteConfirmBusy"
            class="admin-btn-danger">{{ deleteConfirmBusy ? '处理中…' : '删除' }}</button>
        </div>
      </div>
    </div>
    <!-- 通用确认弹窗：替代全部原生 confirm，危险操作红色隔离。 -->
    <div
      v-if="confirmDialog"
      class="admin-picker-backdrop"
      @click.self="closeConfirmDialog">
      <div class="admin-picker admin-confirm-dialog" role="alertdialog" aria-modal="true" :aria-label="confirmDialog.title">
        <div class="admin-delete-confirm-head" v-if="confirmDialog.danger">
          <span class="admin-delete-confirm-icon">!</span>
          <h3>{{ confirmDialog.title }}</h3>
        </div>
        <h3 v-else>{{ confirmDialog.title }}</h3>
        <p class="admin-confirm-body">{{ confirmDialog.body }}</p>
        <div v-if="confirmDialog.error" class="admin-error" role="alert">{{ confirmDialog.error }}</div>
        <div class="admin-row admin-delete-confirm-actions">
          <button @click="closeConfirmDialog" :disabled="confirmDialog.busy">取消</button>
          <button
            ref="confirmDialogBtn"
            @click="runConfirmDialog"
            :disabled="confirmDialog.busy"
            :class="confirmDialog.danger ? 'admin-btn-danger' : 'admin-btn-primary'">{{ confirmDialog.busy ? '处理中…' : confirmDialog.confirmText }}</button>
        </div>
      </div>
    </div>
    <!-- 改名弹窗：替代原生 prompt，带校验错误位。 -->
    <div
      v-if="renameDialog"
      class="admin-picker-backdrop"
      @click.self="closeRenameDialog">
      <form class="admin-picker admin-rename-dialog" role="dialog" aria-modal="true" aria-label="改名" @submit.prevent="submitRename">
        <h3>{{ renameDialog.kind === 'folder' ? '文件夹改名' : '文件改名' }}</h3>
        <label for="admin-rename-input">新名称</label>
        <input
          id="admin-rename-input"
          ref="renameInput"
          v-model="renameDialog.name"
          autocomplete="off"
          :aria-invalid="!!renameDialog.error"
          @input="renameDialog.error = ''" />
        <div v-if="renameDialog.error" class="admin-error" role="alert">{{ renameDialog.error }}</div>
        <div class="admin-row admin-delete-confirm-actions">
          <button type="button" @click="closeRenameDialog" :disabled="renameDialog.busy">取消</button>
          <button type="submit" :disabled="renameDialog.busy" class="admin-btn-primary">{{ renameDialog.busy ? '保存中…' : '保存' }}</button>
        </div>
      </form>
    </div>
    <!-- 账号视角预览：只读展示该账号登录后可见的目录树，不切换会话 -->
    <div
      v-if="permPreview"
      class="admin-picker-backdrop"
      @click.self="closePermPreview">
      <div class="admin-picker admin-perm-preview" role="dialog" aria-modal="true" :aria-label="'以 ' + permPreview.user + ' 的视角预览'">
        <h3>「{{ permPreview.user }}」登录后能看到的目录</h3>
        <p class="admin-desc">{{ permPreview.isAdmin ? '管理员可访问全部文件夹。' : '未受保护的文件夹人人可见；受保护文件夹只显示有规则授权的。' }}<span v-if="permPreview.enabled === false">该账号已停用，当前无法登录。</span></p>
        <div v-if="permPreviewLoading" class="admin-loading" role="status"><span class="admin-spinner" aria-hidden="true"></span>正在加载…</div>
        <div v-else-if="permPreviewError" class="admin-error">{{ permPreviewError }} <button @click="openPermPreview(permPreview.user)">重试</button></div>
        <div v-else-if="!permPreviewRows.length" class="admin-empty">该账号看不到任何文件夹</div>
        <ul v-else class="admin-list admin-perm-preview-tree">
          <li v-for="row in permPreviewRows" :key="row.prefix">
            <div class="admin-tree-row" :style="{ paddingLeft: (row.depth * 16) + 'px' }">
              <button v-if="row.hasChildren" class="admin-tree-exp" @click="togglePermPreviewNode(row.prefix)">{{ permPreviewExpanded[row.prefix] ? "▾" : "▸" }}</button>
              <span v-else class="admin-tree-exp admin-tree-exp-empty" aria-hidden="true"></span>
              <span class="admin-perm-folder-icon"><MimeIcon folder :size="14" /></span>
              <span class="admin-name" :title="row.prefix">{{ folderDisplayName(row.prefix) }}</span>
              <span class="admin-perm-badge" :class="'is-' + row.access">{{ permPreviewAccessText(row.access) }}</span>
            </div>
          </li>
        </ul>
        <p v-if="permPreview.truncated" class="admin-desc">目录较多，只显示前一部分。</p>
        <div class="admin-row">
          <button @click="closePermPreview" class="admin-btn-primary">关闭</button>
        </div>
      </div>
    </div>
    <!-- 权限变更撤销条：切换/删除后 10 秒内可撤销 -->
    <div v-if="permUndo" class="admin-undo-bar" role="status">
      <span class="admin-undo-text">{{ permUndo.text }}</span>
      <button class="admin-undo-btn" @click="runPermUndo">撤销</button>
      <button class="admin-undo-btn" @click="dismissPermUndo" aria-label="关闭">×</button>
    </div>
    <!-- 统计排行悬浮预览：桌面跟随行、手机点按图标居中。 -->
    <div v-if="statsPreview" class="stats-hover-preview"
      :class="{ pinned: statsPreviewPinned }"
      :style="statsPreviewPinned ? {} : { left: statsPreview.x + 'px', top: statsPreview.y + 'px' }"
      role="img" :aria-label="statsPreview.name">
      <img :src="statsPreview.src" :alt="statsPreview.name"
        @error="statsPreviewError" />
      <span class="stats-hover-preview-name">{{ statsPreview.name }}</span>
      <button v-if="statsPreviewPinned" type="button"
        class="stats-hover-preview-close" aria-label="关闭预览"
        @click="statsPreviewClose">×</button>
    </div>
    <div v-if="statsPreviewPinned" class="stats-hover-preview-mask"
      @click="statsPreviewClose"></div>
    <!-- 删除撤销条：与前台一致，10 秒后才真正删除。 -->
    <div v-if="pendingDelete" class="admin-undo-bar" role="status">
      <span class="admin-undo-text">已删除「{{ pendingDelete.name }}」，{{ pendingDelete.remaining }} 秒后真删</span>
      <button class="admin-undo-btn" @click="undoPendingDelete">撤销</button>
    </div>
  </div>
</template>

<script>
import { defineAsyncComponent } from 'vue';
import MimeIcon from './MimeIcon.vue';

const AlbumAdmin = defineAsyncComponent(() => import('./AlbumAdmin.vue'));
import { resolveFileType, albumMediaKind } from '/assets/file-type.mjs';
import {
  beginClipboardCopy,
  checkExistingKeys,
  copyTextToClipboard,
  filesFromDataTransfer,
  multipartUpload,
  showPanToast,
  showPanToastPending,
  uploadAlbumThumbs,
} from '/assets/main.mjs';

// 文件夹图标统一走 MimeIcon 的 folder 形态（与文件类型同一徽章组件）。
export default {
  components: { MimeIcon, AlbumAdmin },
  data: () => ({
    view: 'login',
    tab: 'overview',
    user: null,
    isAdmin: false,
    loginUser: '',
    loginPass: '',
    loginError: '',
    loginBusy: false,
    prismEnabled: false,
    globalError: '',
    // 概览（GET /api/admin/overview）：存储、分享、挂载、账号四个数
    // + 最近动态；登录后默认落地页。
    overview: null,
    overviewSeq: 0,
    overviewLoading: false,
    overviewError: '',
    // 挂载（GET/POST /api/admin/mounts）：OAuth 配置。clientSecret
    // 只在保存时发，留空表示不改；服务端只回 hasSecret，绝不回显。
    mountGoogle: { enabled: false, clientId: '', clientSecret: '', redirectUri: '', scopes: [], hasSecret: false },
    mountLoading: false,
    mountSaving: false,
    mountError: '',
    mountOk: '',
    // 文件
    cwd: '',
    files: [],
    folders: [],
    filesLoading: false,
    filesError: '',
    fileSearch: '',
    globalSearchResults: [],
    globalSearchTotal: 0,
    globalSearchLoading: false,
    globalSearchLoadingMore: false,
    globalSearchError: false,
    globalSearchTruncated: false,
    globalSearchTimer: null,
    globalSearchAbort: null,
    globalSearchSeq: 0,
    highlightKey: '',
    fileSortKey: 'name',
    fileSortDir: 'asc',
    navAtStart: true,
    navAtEnd: false,
    confirmDialog: null,
    renameDialog: null,
    pendingDelete: null,
    // 请求序号 guard：快速连点文件夹时，旧响应后到直接丢弃。
    adminFetchSeq: 0,
    uploadError: '',
    uploadSummary: '',
    uploadQueue: [],
    uploadQueueSeq: 0,
    uploading: false,
    uploadLoginExpired: false,
    uploadBatchIds: [],
    uploadBatchIndex: 0,
    uploadBatchCount: 0,
    uploadBatchLoaded: 0,
    uploadBatchTotal: 0,
    newFolderName: '',
    actionError: '',
    actionOk: '',
    // 受保护
    protList: [],
    protPick: '',
    protError: '',
    protOk: '',
    protCorrupted: false,
    protBusy: false,
    protTopFolders: [],
    protFoldersLoading: false,
    protFoldersError: '',
    // 文件树：扁平可见行（kind: folder | empty），展开按需拉子文件夹；
    // 子级缓存于 protTreeChildren，折叠只收行不丢缓存；失败节点进 protTreeFailed。
    protTreeRows: [],
    protTreeChildren: {},
    protTreeExpanded: {},
    protTreeLoading: {},
    protTreeFailed: [],
    // 服务端重载代次：勾选框的 DOM 状态会被浏览器原生点击改写，Vue 的 :checked
    // diff 看不到这次改动，失败重载时必须靠 key 换代重建输入框才能复原服务端真相。
    protSeq: 0,
    // 文件夹选择器：受保护增加、分享、规则、移动四处共用；单选，确认才写回。
    // 树状态与受保护树互相独立（各自的缓存与展开态），互不干扰。
    pickerOpen: false,
    pickerTarget: '',
    pickerSelected: '',
    pickerMoveKey: '',
    pickerTopFolders: [],
    pickerRootLoading: false,
    pickerRootError: '',
    pickerRows: [],
    pickerChildren: {},
    pickerExpanded: {},
    pickerLoading: {},
    pickerFailed: [],
    // WebDAV
    davEnabled: null,
    davSwitchBusy: false,
    davError: '',
    davOk: '',
    davCopyOk: '',
    // 短链（总开关：关闭时全部短链入口与配置区隐藏，开关本身常驻）。
    shortenEnabled: true,
    // Theme skin: site-wide setting stored in D1 settings (key skin).
    skinLocal: 'original',
    skinSaving: false,
    skinError: '',
    skinOk: '',
    shortenSwitchBusy: false,
    shortenBaseUrl: '',
    shortenToken: '',
    shortenHasToken: false,
    shortenConfigured: false,
    shortenSource: 'none',
    shortenCorrupted: false,
    shortenError: '',
    shortenOk: '',
    // 分享
    shares: [],
    shareForm: { prefix: '', code: '', expiresIn: '30d', noCode: false },
    shareResult: null,
    shareError: '',
    shareOk: '',
    shareWarn: '',
    // 手动复制兜底框（剪贴板两种写法都失败时用，替代 window.prompt）。
    showManualCopy: false,
    manualCopyTitle: '',
    manualCopyText: '',
    // 删除文件夹确认框：自定义弹窗替代原生 window.confirm。
    // deleteConfirm 为 null 时不显示；非 null 时为
    // { folder, name, info }，info 是 delete-folder preview 的回包。
    deleteConfirm: null,
    deleteConfirmBusy: false,
    shareBusy: false,
    shareFilterPrefix: 'all',
    shareFilterStatus: 'all',
    shareFilterOpen: false,
    shareFilterSearch: '',
    shareFilterExpanded: {},
    openSelect: '',
    shareExpiryOptions: [
      { value: '30d', label: '30 天' },
      { value: '7d', label: '7 天' },
      { value: 'permanent', label: '永久' },
    ],
    shareStatusOptions: [
      { value: 'all', label: '全部状态' },
      { value: 'active', label: '正常' },
      { value: 'expired', label: '已过期' },
      { value: 'locked', label: '已锁定' },
      { value: 'disabled', label: '已停用' },
    ],
    shareMenuSlug: null,
    // 统计排行（GET /api/admin/stats）：范围 + 排序都走服务端。
    stats: null,
    statsLoading: false,
    statsError: '',
    statsRange: '30d',
    statsSort: 'downloads',
    statsTrendDay: '',
    statsPreview: null,
    statsPreviewPinned: false,
    statsRanges: [
      { id: 'today', label: '今天' },
      { id: '7d', label: '7 天' },
      { id: '30d', label: '30 天' },
      { id: 'all', label: '全部' },
    ],
    shareExpanded: {},
    shareCodeHidden: {},
    shareCodeEditing: {},
    shareCodeBusy: {},
    shareCodeError: {},
    shareShortlinks: {},
    shareShortlinksLoading: {},
    shareShortlinksError: {},
    // 账号
    users: [],
    acctError: '',
    acctOk: '',
    myNewPass: '',
    myNewPass2: '',
    newAcct: { user: '', password: '', role: 'user', davEnabled: false },
    // 权限
    rules: [],
    permError: '',
    permOk: '',
    permLoading: false,
    permUsers: [],
    permProtected: [],
    permAudit: [],
    permAuditExpanded: false,
    permSearch: '',
    permFilterUser: '',
    permBusy: '',
    permCreating: false,
    permBatchResults: [],
    permUndo: null,
    permPreview: null,
    permPreviewLoading: false,
    permPreviewError: '',
    permPreviewExpanded: {},
    permCollapsed: {},
    pickerSearch: '',
    pickerMulti: [],
    newRule: { user: '', prefixes: [], access: 'read' },
    // 上传限制
    limitMaxFile: 500,
    limitDaily: 2048,
    limitTotal: 0,
    limitExpiry: 0,
    limitError: '',
    limitOk: '',
  }),

  computed: {
    // 侧栏四组：内容 / 连接 / 访问 / 系统。角标只给有明确数量的项
    //（文件对象数、分享数、已启用挂载数、账号数），其余不显示。
    navGroups() {
      const o = this.overview;
      return [
        { id: 'content', label: '内容', items: [
          { id: 'files', label: '文件', badge: o ? o.storage.fileCount : null },
          { id: 'shares', label: '分享', badge: o ? o.shares.count : null },
          { id: 'albums', label: '相册', badge: null },
          { id: 'stats', label: '统计排行', badge: null },
          { id: 'shorten', label: '短链', badge: null },
        ] },
        { id: 'connection', label: '连接', items: [
          { id: 'dav', label: 'WebDAV', badge: null },
          { id: 'mounts', label: '挂载', badge: o ? o.mounts.enabled.length : null },
        ] },
        { id: 'access', label: '访问', items: [
          { id: 'accounts', label: '账号', badge: o ? o.accounts.count : null },
          { id: 'permissions', label: '权限', badge: null },
          { id: 'protection', label: '受保护文件夹', badge: null },
        ] },
        { id: 'system', label: '系统', items: [
          { id: 'limits', label: '上传限制', badge: null },
          { id: 'skin', label: '主题皮肤', badge: null },
        ] },
      ];
    },

    // File and album trends are separate panels, each showing
    // only the span that has its own data: leading/trailing
    // all-zero days are folded away (the caption says how many).
    statsFileTrendSeries() {
      return this.statsTrendSpan((d) => (d.opens || 0)
        + (d.downloads || 0) + (d.davDownloads || 0) > 0);
    },
    statsAlbumTrendSeries() {
      return this.statsTrendSpan((d) => (d.albumViews || 0) > 0);
    },
    statsFileTrendFolded() {
      const series = (this.stats && this.stats.series) || [];
      return Math.max(0, series.length
        - this.statsFileTrendSeries.length);
    },
    statsAlbumTrendFolded() {
      const series = (this.stats && this.stats.series) || [];
      return Math.max(0, series.length
        - this.statsAlbumTrendSeries.length);
    },
    statsFileTrendActive() {
      return this.statsTrendActiveOf(this.statsFileTrendSeries);
    },
    statsAlbumTrendActive() {
      return this.statsTrendActiveOf(this.statsAlbumTrendSeries);
    },
    statsFileTrendText() {
      const d = this.statsFileTrendActive;
      if (!d) return '';
      return this.statsDayFull(d.day) + ' · 打开 ' + (d.opens || 0)
        + ' · 下载 ' + ((d.downloads || 0) + (d.davDownloads || 0))
        + '（网页 ' + (d.downloads || 0)
        + ' · WebDAV ' + (d.davDownloads || 0) + '）';
    },
    statsAlbumTrendText() {
      const d = this.statsAlbumTrendActive;
      if (!d) return '';
      return this.statsDayFull(d.day)
        + ' · 相册浏览 ' + (d.albumViews || 0);
    },
    statsFileTrendMax() {
      let max = 0;
      for (const d of this.statsFileTrendSeries) {
        max = Math.max(max, d.opens || 0,
          (d.downloads || 0) + (d.davDownloads || 0));
      }
      return max;
    },
    statsAlbumTrendMax() {
      let max = 0;
      for (const d of this.statsAlbumTrendSeries) {
        max = Math.max(max, d.albumViews || 0);
      }
      return max;
    },
    // Album folders (any album views) rank in their own section;
    // everything else is the file ranking. Sorting is display
    // only over the rows already returned.
    statsAlbumRows() {
      const rows = ((this.stats && this.stats.rows) || [])
        .filter((r) => (r.albumViews || 0) > 0);
      return rows.sort((a, b) =>
        (b.albumViews || 0) - (a.albumViews || 0)
        || b.opens - a.opens || a.code.localeCompare(b.code))
        .slice(0, 15);
    },
    statsFileRows() {
      const rows = ((this.stats && this.stats.rows) || [])
        .filter((r) => !(r.albumViews > 0));
      const keyOf = {
        downloads: (r) => this.statsTotalDownloads(r),
        opens: (r) => r.opens,
      }[this.statsSort] || ((r) => this.statsTotalDownloads(r));
      return rows.sort((a, b) => keyOf(b) - keyOf(a)
        || this.statsTotalDownloads(b) - this.statsTotalDownloads(a)
        || b.opens - a.opens || a.code.localeCompare(b.code))
        .slice(0, 15);
    },
    statsSortNote() {
      const names = {
        downloads: '下载', opens: '打开',
      };
      const name = names[this.statsSort] || '下载';
      return (this.statsSort === 'downloads' ? '默认按' : '当前按')
        + name + '从高到低';
    },

    // 存储已用百分比（不限量时为 0）。
    storagePct() {
      const o = this.overview;
      if (!o || !o.storage.totalMb) return 0;
      const total = o.storage.totalMb * 1024 * 1024;
      if (!total) return 0;
      return Math.min(100, Math.round((o.storage.totalBytes / total) * 100));
    },

    // 概览一句话：最值得注意的那件事，优先报存储告急。
    overviewSentence() {
      const o = this.overview;
      if (!o) return '';
      if (o.storage.totalMb && this.storagePct >= 90) {
        return '存储快满了（已用 ' + this.storagePct + '%），先清一清再传新文件。';
      }
      if (o.mounts.enabled.length) {
        return o.mounts.enabled.map((p) => p.name).join('、') + ' 已接好，存储用了 ' + (o.storage.totalMb ? this.storagePct + '%' : '不限量') + '，一切正常。';
      }
      if (o.shares.count) {
        return '有 ' + o.shares.count + ' 条分享在跑，存储用了 ' + (o.storage.totalMb ? this.storagePct + '%' : '不限量') + '。';
      }
      return '一切正常，存储' + (o.storage.totalMb ? '用了 ' + this.storagePct + '%' : '不限量') + '。';
    },

    // 侧栏底部状态行：绿点 = 服务正常。
    overviewOk() {
      return !!this.overview && !this.overviewError;
    },
    overviewStatusText() {
      if (this.overviewLoading && !this.overview) return '正在加载…';
      if (this.overviewError) return '服务异常';
      if (this.overview) return '服务正常';
      return '未加载';
    },

    davAddr() {
      return window.location.origin + '/dav';
    },

    shortenSourceText() {
      if (this.shortenSource === 'admin') return '后台配置';
      if (this.shortenSource === 'env') return '环境变量';
      return '未配置';
    },

    shareResultLink() {
      const r = this.shareResult;
      if (!r) return '';
      if (typeof r.shareUrl === 'string' && r.shareUrl.startsWith('/s/')
          && r.shareUrl.length > 3) {
        return window.location.origin + r.shareUrl;
      }
      if (typeof r.slug === 'string' && /^[A-Za-z0-9_-]+$/.test(r.slug)) {
        return window.location.origin + '/s/' + r.slug;
      }
      return '';
    },

    visibleFolders() {
      const list = this.folders;
      const m = this.fileSortDir === 'asc' ? 1 : -1;
      return list.slice().sort((a, b) => (this.fileSortKey === 'name'
        ? this.naturalCompare(this.folderDisplayName(a),
          this.folderDisplayName(b)) * m : 0));
    },

    visibleFiles() {
      const list = this.files;
      const m = this.fileSortDir === 'asc' ? 1 : -1;
      return list.slice().sort((a, b) => {
        if (this.fileSortKey === 'size') return ((a.size || 0) - (b.size || 0)) * m;
        if (this.fileSortKey === 'date') {
          return ((new Date(a.uploaded || 0).getTime() || 0)
            - (new Date(b.uploaded || 0).getTime() || 0)) * m;
        }
        return this.naturalCompare(a.key.split('/').pop(),
          b.key.split('/').pop()) * m;
      });
    },

    // 文件夹筛选数据源：只列真文件夹。分享 prefix 恒以 / 结尾，
    // 文件分享（如 .mp3/.pdf）也带尾斜杠，绝不能直接当文件夹列出
    // （旧 shareFilterPrefixes 把全部 prefix 平铺，文件混进筛选）。
    // 真伪以 shareIsFolder 为准（服务端 kind：扩展名推断 + R2 head
    // 精修，与 file-type 单一真相源一致）：文件夹分享取其自身及
    // 全部祖先；文件分享只取其所在目录链（叶子文件本身不入树），
    // 这样按所在文件夹仍能筛到该文件分享。
    shareFilterFolders() {
      const seen = {};
      for (const s of this.shares) {
        const parts = String(s.prefix || '').replace(/\/+$/, '')
          .split('/').filter(Boolean);
        const depth = this.shareIsFolder(s) ? parts.length
          : parts.length - 1;
        let acc = '';
        for (let i = 0; i < depth; i++) {
          acc += parts[i] + '/';
          seen[acc] = true;
        }
      }
      return Object.keys(seen).sort((a, b) => a.localeCompare(b, 'zh'));
    },

    shareFilterTreeRows() {
      const folders = this.shareFilterFolders;
      const countOf = (prefix) => this.shares.filter(
        (s) => String(s.prefix || '').startsWith(prefix)).length;
      const nameOf = (prefix) => prefix.replace(/\/+$/, '')
        .split('/').pop() || prefix;
      const q = this.shareFilterSearch.trim().toLowerCase();
      if (q) {
        return folders.filter((f) => f.toLowerCase().includes(q))
          .map((f) => ({ prefix: f, name: nameOf(f), depth: 0,
            hasChildren: false, count: countOf(f) }));
      }
      const children = {};
      const roots = [];
      for (const f of folders) {
        const parts = f.replace(/\/+$/, '').split('/');
        const parent = parts.length > 1
          ? parts.slice(0, -1).join('/') + '/' : '';
        if (parent && folders.includes(parent)) {
          (children[parent] = children[parent] || []).push(f);
        } else roots.push(f);
      }
      const rows = [];
      const walk = (list, depth) => {
        for (const f of list) {
          const kids = children[f] || [];
          rows.push({ prefix: f, name: nameOf(f), depth,
            hasChildren: kids.length > 0, count: countOf(f) });
          if (kids.length && this.shareFilterExpanded[f] !== false) {
            walk(kids, depth + 1);
          }
        }
      };
      walk(roots, 0);
      return rows;
    },

    shareFilterLabel() {
      if (this.shareFilterPrefix === 'all') return '全部文件夹';
      return this.shareFolderName(this.shareFilterPrefix);
    },

    filteredShares() {
      return this.shares.filter((s) => {
        if (this.shareFilterPrefix !== 'all'
          && !String(s.prefix || '').startsWith(this.shareFilterPrefix)) {
          return false;
        }
        if (this.shareFilterStatus !== 'all'
          && this.shareStatus(s) !== this.shareFilterStatus) return false;
        return true;
      });
    },

    hasFailedRows() {
      return this.uploadQueue.some((row) => row.status === 'failed'
        || row.status === 'cleaned');
    },

    hasDoneRows() {
      return this.uploadQueue.some((row) => row.status === 'done'
        || row.status === 'skipped');
    },

    totalPercent() {
      if (!this.uploadBatchTotal) return 0;
      return Math.min(100,
        Math.round((this.uploadBatchLoaded / this.uploadBatchTotal) * 100));
    },

    // 规则账号下拉选项：D1 账号表 + 当前登录账号（env-admin 可能不在表里，
    // 不补进来的话它反而建不了规则）。
    permUserOptions() {
      const names = this.users.map((u) => u.user);
      if (this.user && !names.includes(this.user)) names.push(this.user);
      return names;
    },

    // 权限页概览计数：账号（含当前登录管理员）、规则、受保护文件夹。
    permStats() {
      return {
        accounts: this.permUserOptions.length,
        rules: this.rules.length,
        protected: this.permProtected.length,
      };
    },

    // 按账号分组：账号表全部账号 + 有规则但不在账号表的账号
    // （如 env 管理员）+ 当前登录账号；规则挂到各自账号卡下。
    permGroups() {
      const byUser = {};
      const ensure = (user, role, enabled) => {
        if (!byUser[user]) {
          byUser[user] = { user, role: role || 'user', enabled, rules: [] };
        }
        return byUser[user];
      };
      for (const u of this.permUsers) ensure(u.user, u.role, u.enabled);
      for (const u of this.users) {
        const g = ensure(u.user, u.role, u.enabled);
        g.role = u.role;
        g.enabled = u.enabled;
      }
      if (this.user) ensure(this.user, 'admin', true);
      for (const r of this.rules) ensure(r.user).rules.push(r);
      const groups = Object.values(byUser);
      for (const g of groups) {
        g.rules.sort((a, b) => a.prefix.localeCompare(b.prefix));
      }
      groups.sort((a, b) => {
        if ((a.role === 'admin') !== (b.role === 'admin')) {
          return a.role === 'admin' ? -1 : 1;
        }
        return a.user.localeCompare(b.user);
      });
      return groups;
    },

    permFilteredGroups() {
      const q = this.permSearch.trim().toLowerCase();
      return this.permGroups
        .filter((g) => !this.permFilterUser || g.user === this.permFilterUser)
        .map((g) => {
          if (!q) return g;
          if (g.user.toLowerCase().includes(q)) return g;
          const rules = g.rules.filter(
            (r) => r.prefix.toLowerCase().includes(q));
          return rules.length ? { ...g, rules } : null;
        })
        .filter(Boolean);
    },

    pickerVisibleRows() {
      const q = this.pickerSearch.trim().toLowerCase();
      if (!q) return this.pickerRows;
      return this.pickerRows.filter((r) => r.kind === 'folder'
        && r.prefix.toLowerCase().includes(q));
    },

    newRuleSummary() {
      if (!this.newRule.user) return '尚未选择账号。';
      if (!this.newRule.prefixes.length) {
        return '给「' + this.newRule.user + '」授权：尚未选文件夹。';
      }
      return '「' + this.newRule.user + '」将可' + this.accessText(this.newRule.access)
        + '访问 ' + this.newRule.prefixes.length + ' 个文件夹及其子文件夹。';
    },

    // 视角预览树展平为行（展开态控制子行显隐）。
    permPreviewRows() {
      const rows = [];
      const walk = (nodes, depth) => {
        for (const n of nodes || []) {
          rows.push({
            prefix: n.prefix,
            access: n.access,
            depth,
            hasChildren: !!(n.children && n.children.length),
          });
          if (this.permPreviewExpanded[n.prefix]) walk(n.children, depth + 1);
        }
      };
      if (this.permPreview) walk(this.permPreview.tree, 0);
      return rows;
    },

    // 树里管不到的已保护前缀：树外孤 prefix（文件夹已删）与加载失败分支下的
    // prefix；树内子目录已由树行管理，不再重复进组。存储的前缀都以 / 结尾，
    // startsWith 不会把 App2/ 误算成 App/ 的子级。
    protOther() {
      return this.protList.filter((p) => {
        if (this.protTopFolders.includes(p)) return false;
        if (this.protTreeFailed.some((f) => p !== f
        && p.startsWith(f))) return true;
        if (this.protTopFolders.some((t) => p.startsWith(t))) return false;
        return true;
      });
    },
  },

  watch: {
    fileSearch() {
      this.scheduleGlobalSearch();
    },
    // 操作反馈（删除/新建/复制短链等）改走顶部悬浮提示后，成功提示 5 秒
    // 自动消失，错误提示 8 秒自动消失；用户也可点 × 立即关闭。
    // 计时到时两条一起清，避免旧的成功提示在错误消失后又冒出来。
    actionOk(val) {
      if (!val) return;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { this.actionOk = ''; this.actionError = ''; }, 5000);
    },
    actionError(val) {
      if (!val) return;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { this.actionOk = ''; this.actionError = ''; }, 8000);
    },
  },

  methods: {
    // 一键换装：dataset + localStorage + favicon 一次写完，当前页立即
    // 生效、不刷新。优先走 <head> 里的共享助手，未加载时本地兜底。
    applySkin(skin) {
      if (skin !== 'starship' && skin !== 'original') return;
      if (window.__panSkin) {
        window.__panSkin.applySkin(skin);
        return;
      }
      document.documentElement.dataset.skin = skin;
      try { localStorage.setItem('pan-skin', skin); }
      catch (e) {}
      const links = document.querySelectorAll('link[rel="icon"]');
      links.forEach((l) => l.parentNode && l.parentNode.removeChild(l));
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/png';
      link.href = skin === 'starship'
          ? '/assets/planet-favicon.png?v=2' : '/favicon.ico';
      document.head.appendChild(link);
    },

    async readJson(res) {
      try {
        return await res.json();
      } catch (e) {
        return {};
      }
    },

    goLogin(msg) {
      this.view = 'login';
      this.user = null;
      this.isAdmin = false;
      this.overview = null;
      this.clearOverviewCache();
      if (msg) this.loginError = msg;
    },

    // 概览 SWR 缓存：按账号隔离存 sessionStorage，秒开先显旧数据、
    // 后台静默刷新；退出/失效时全清，不跨账号串数据。
    overviewCacheKey() {
      return 'pan-admin-overview:' + (this.user || '');
    },

    clearOverviewCache() {
      try {
        const keys = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith('pan-admin-overview:')) keys.push(k);
        }
        keys.forEach((k) => sessionStorage.removeItem(k));
      } catch (e) {}
    },

    hydrateOverviewCache() {
      if (this.overview || !this.user) return;
      try {
        const raw = sessionStorage.getItem(this.overviewCacheKey());
        if (!raw) return;
        const data = JSON.parse(raw);
        if (data && data.storage && data.shares && data.accounts
            && data.mounts) {
          this.overview = data;
        }
      } catch (e) {}
    },

    async checkStatus() {
      try {
        const res = await fetch('/api/auth/status');
        const data = await this.readJson(res);
        this.prismEnabled = !!(data && data.prismEnabled);
        if (res.ok && data.loggedIn) {
          this.user = data.user;
          this.isAdmin = !!data.isAdmin;
          // 普通账号没有管理权限：不进控制台，直接在登录页明说，
          // 别放进去再让 9 个栏目逐个报“加载失败”。
          if (!this.isAdmin) {
            this.view = 'login';
            this.loginError = '当前账号没有管理员权限，请用管理员账号登录';
            return;
          }
          this.view = 'console';
          this.loadOverview();
          this.restorePendingDelete();
          // 文件列表不在概览首屏预拉：切到「文件」页时 switchTab
          // 会拉（2026-12-22 性能批次 A 启动请求裁剪）。
        } else {
          this.view = 'login';
        }
      } catch (e) {
        this.view = 'login';
      }
    },

    async doLogin() {
      this.loginError = '';
      this.loginBusy = true;
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: this.loginUser,
          password: this.loginPass }),
        });
        if (res.status === 401) {
          this.loginError = '账号或密码错误';
          return;
        }
        if (!res.ok) {
          this.loginError = '登录失败，请重试';
          return;
        }
        // 登录成功后用状态接口确认身份再进控制台
        const st = await fetch('/api/auth/status');
        const data = await this.readJson(st);
        if (!st.ok || !data.loggedIn) {
          this.loginError = '登录失败，请重试';
          return;
        }
        this.user = data.user;
        this.isAdmin = !!data.isAdmin;
        // 普通账号没有管理权限：不进控制台，直接在登录页明说，
        // 别放进去再让 9 个栏目逐个报“加载失败”。
        if (!this.isAdmin) {
          this.loginError = '当前账号没有管理员权限，请用管理员账号登录';
          return;
        }
        this.loginPass = '';
        this.view = 'console';
        this.tab = 'overview';
        this.loadOverview();
        this.restorePendingDelete();
      } catch (e) {
        this.loginError = '登录失败，请重试';
      } finally {
        this.loginBusy = false;
      }
    },

    async doLogout() {
      try {
        await fetch('/api/auth/logout', { method: 'POST' });
      } catch (e) { /* 退出失败也回到登录页，不静默 */ }
      this.view = 'login';
      this.user = null;
      this.loginPass = '';
      this.overview = null;
      this.clearOverviewCache();
    },

    async saveSkin(skin) {
      this.skinError = '';
      this.skinOk = '';
      this.skinSaving = true;
      try {
        const res = await fetch('/api/admin/skin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ skin }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          const data = await this.readJson(res);
          this.skinError = data.error ? `保存失败：${data.error}`
              : '保存失败，请重试';
          return;
        }
        const data = await res.json();
        this.skinLocal = data.skin || skin;
        try { localStorage.setItem('pan-skin', this.skinLocal); }
        catch (e) {}
        // 一键换装：保存成功即在当前页生效，不用刷新。
        this.applySkin(this.skinLocal);
        this.skinOk = '已切换，全站即时生效';
      } catch (e) {
        this.skinError = '保存失败，请重试';
      } finally {
        this.skinSaving = false;
      }
    },

    switchTab(t) {
      this.tab = t;
      this.globalError = '';
      this.$nextTick(() => this.scrollNavToCurrent());
      if (t === 'overview') this.loadOverview();
      if (t === 'files') this.fetchFilesAdmin();
      if (t === 'protection') { this.loadProtection(); this.loadProtFolders(); }
      if (t === 'shares') this.loadShares();
      if (t === 'stats') this.loadStats();
      if (t === 'dav') this.loadDav();
      if (t === 'shorten') this.loadShorten();
      if (t === 'accounts') this.loadAccounts();
      if (t === 'permissions') {
        this.loadPermissions();
        if (!this.users.length) this.loadAccounts();
      }
      if (t === 'limits') this.loadLimits();
      if (t === 'mounts') this.loadMounts();
    },

    setStatsRange(range) {
      if (this.statsRange === range) return;
      this.statsRange = range;
      this.loadStats();
    },

    setStatsSort(sort) {
      this.statsSort = sort;
    },

    statsTrendSpan(has) {
      const series = (this.stats && this.stats.series) || [];
      const first = series.findIndex(has);
      if (first < 0) return [];
      let last = series.length - 1;
      while (last > first && !has(series[last])) last--;
      return series.slice(first, last + 1);
    },
    statsTrendActiveOf(series) {
      if (!series.length) return null;
      return series.find((d) => d.day === this.statsTrendDay)
        || series[series.length - 1];
    },
    statsTotalDownloads(r) {
      return (r.downloads || 0) + (r.davDownloads || 0);
    },
    // 统计排行：范围走服务端聚合接口，排序为展示层重排。
    statsBarHeight(n, max) {
      if (!max || !n) return '0%';
      return Math.max(4, Math.round(n / max * 100)) + '%';
    },
    statsDayFull(day) {
      const parts = String(day || '').split('-');
      if (parts.length !== 3) return day || '';
      return Number(parts[1]) + '月' + Number(parts[2]) + '日';
    },
    // Thin date labels to about eight, always keeping both ends;
    // a label too close to the last one is dropped so labels
    // never collide or clip at the chart edges.
    statsDayLabel(day, idx, n) {
      if (n <= 8) return day.slice(5).replace('-', '/');
      const step = Math.ceil(n / 8);
      const last = n - 1;
      if (idx === 0 || idx === last) {
        return day.slice(5).replace('-', '/');
      }
      if (idx % step !== 0 || last - idx < Math.ceil(step / 2)) {
        return '';
      }
      return day.slice(5).replace('-', '/');
    },
    // Zero stays blank so real numbers are all the eye sees.
    statsNumText(n) {
      return n ? String(n) : '';
    },
    // Path line under the name (empty when it would just repeat
    // the name and there is no direct-download note to carry).
    // Parent folder only: repeating the full file name in the
    // path line is what made rows look bloated.
    statsPathLine(r) {
      if (!r.key) return '';
      const parts = r.key.replace(/\/+$/, '').split('/').filter(Boolean);
      parts.pop();
      return parts.length ? parts.join('/') + '/' : '';
    },
    // Only direct downloads get a note, as small text after the
    // path: downloads with no share-page opens never went
    // through a share page; downloads beyond opens partly did.
    statsDirectNote(r) {
      if (!r.opens && r.downloads > 0) return '直链下载';
      if (r.opens > 0 && r.downloads > r.opens) return '含直链下载';
      return '';
    },
    async loadStats() {
      if (this.statsLoading) return;
      this.statsLoading = true;
      this.statsError = '';
      try {
        const res = await fetch('/api/admin/stats?range='
          + encodeURIComponent(this.statsRange)
          + '&sort=' + encodeURIComponent(this.statsSort));
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.statsError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.statsError = '加载失败，请重试';
          return;
        }
        this.stats = data;
        const series = data.series || [];
        const active = [...series].reverse().find((d) =>
          (d.opens || 0) + (d.downloads || 0)
            + (d.davDownloads || 0) + (d.albumViews || 0) > 0);
        this.statsTrendDay = active ? active.day : '';
      } catch (e) {
        this.statsError = '加载失败，请重试';
      } finally {
        this.statsLoading = false;
      }
    },

    // 概览：四个数 + 最近动态（GET /api/admin/overview）。
    async loadOverview(force) {
      if (this.overviewLoading && force !== true) return;
      const seq = ++this.overviewSeq;
      this.hydrateOverviewCache();
      this.overviewLoading = true;
      this.overviewError = '';
      try {
        const res = await fetch('/api/admin/overview', { cache: 'no-store' });
        if (seq !== this.overviewSeq) return;
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          if (!this.overview) this.overviewError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (seq !== this.overviewSeq) return;
        if (!res.ok) {
          if (!this.overview) this.overviewError = '加载失败，请重试';
          return;
        }
        this.overview = data;
        try {
          sessionStorage.setItem(
            this.overviewCacheKey(), JSON.stringify(data));
        } catch (e) {}
      } catch (e) {
        if (seq === this.overviewSeq && !this.overview) {
          this.overviewError = '加载失败，请重试';
        }
      } finally {
        if (seq === this.overviewSeq) this.overviewLoading = false;
      }
    },

    // 变更后概览/角标实时：先本地同步已知计数（立即可见），
    // 再强制重拉服务端真相（刷新一致）；重拉失败保留本地值。
    refreshOverview() {
      this.loadOverview(true);
    },

    syncSharesOverview() {
      if (!this.overview || !this.overview.shares) return;
      const now = Math.floor(Date.now() / 1000);
      const active = this.shares.filter((x) => x.enabled
        && (!x.expiresAt || x.expiresAt > now)).length;
      const recent = this.shares.slice()
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, 3)
        .map((x) => ({ slug: x.slug, prefix: x.prefix,
          createdAt: x.createdAt, enabled: !!x.enabled,
          expiresAt: x.expiresAt || null,
          lockedUntil: x.lockedUntil || 0 }));
      this.overview = Object.assign({}, this.overview, {
        shares: Object.assign({}, this.overview.shares,
          { count: active, recent }),
      });
    },

    syncAccountsOverview() {
      if (!this.overview || !this.overview.accounts) return;
      this.overview = Object.assign({}, this.overview, {
        accounts: {
          count: this.users.length,
          adminCount: this.users.filter((u) => u.role === 'admin').length,
        },
      });
    },

    recentShareStatus(a) {
      const now = Math.floor(Date.now() / 1000);
      if (a.expiresAt && a.expiresAt <= now) return 'expired';
      if (a.enabled === false) return 'disabled';
      if (a.lockedUntil && a.lockedUntil > now) return 'locked';
      return 'active';
    },

    recentShareStatusText(a) {
      return { active: '正常', expired: '已过期',
        disabled: '已停用', locked: '已锁定' }[this.recentShareStatus(a)];
    },

    accessText(access) {
      return { read: '只读', write: '可写', none: '无权限' }[access] || access;
    },

    naturalCompare(a, b) {
      return String(a).localeCompare(String(b), 'zh', { numeric: true });
    },

    onFileSort(key) {
      if (this.fileSortKey === key) {
        this.fileSortDir = this.fileSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        this.fileSortKey = key;
        this.fileSortDir = key === 'date' ? 'desc' : 'asc';
      }
    },

    fileSortArrow(key) {
      if (this.fileSortKey !== key) return '';
      return this.fileSortDir === 'asc' ? ' ▲' : ' ▼';
    },

    enterFolder(f) {
      this.cwd = f;
      this.fileSearch = '';
      this.fetchFilesAdmin();
    },

    onNavScroll() {
      const nav = this.$refs.adminNav;
      if (!nav) return;
      this.navAtStart = nav.scrollLeft <= 4;
      this.navAtEnd = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4;
    },

    scrollNavToCurrent() {
      const nav = this.$refs.adminNav;
      if (!nav) return;
      const item = nav.querySelector('[data-tab="' + this.tab + '"]');
      if (item && nav.scrollWidth > nav.clientWidth) {
        item.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
      this.onNavScroll();
    },

    // 通用确认弹窗（替代原生 confirm）：onConfirm 返回 false 或
    // 抛错时弹窗保留并显示错误，可重试或取消（失败回滚）。
    openConfirmDialog(opts) {
      this.confirmDialog = Object.assign(
        { danger: false, busy: false, error: '', confirmText: '确定' }, opts);
      this.$nextTick(() => {
        const btn = this.$refs.confirmDialogBtn;
        if (btn) btn.focus();
      });
    },

    closeConfirmDialog() {
      if (this.confirmDialog && this.confirmDialog.busy) return;
      this.confirmDialog = null;
    },

    async runConfirmDialog() {
      const dlg = this.confirmDialog;
      if (!dlg || dlg.busy) return;
      dlg.busy = true;
      dlg.error = '';
      try {
        const ok = await dlg.onConfirm();
        if (ok === false) {
          dlg.busy = false;
          if (!dlg.error) dlg.error = '操作失败，请重试';
          return;
        }
        this.confirmDialog = null;
      } catch (e) {
        dlg.busy = false;
        dlg.error = '操作失败，请重试';
      }
    },

    // 全盘搜索（后台文件页）：防抖 + 取消旧请求 + 分页，与前台同接口。
    scheduleGlobalSearch() {
      if (this.globalSearchTimer) clearTimeout(this.globalSearchTimer);
      if (!this.fileSearch.trim()) {
        this.globalSearchResults = [];
        this.globalSearchTotal = 0;
        this.globalSearchLoading = false;
        if (this.globalSearchAbort) this.globalSearchAbort.abort();
        return;
      }
      this.globalSearchLoading = true;
      this.globalSearchTimer = setTimeout(
        () => this.runGlobalSearch(true), 300);
    },

    async runGlobalSearch(reset) {
      const q = this.fileSearch.trim();
      if (!q) return;
      if (this.globalSearchAbort) this.globalSearchAbort.abort();
      const controller = new AbortController();
      this.globalSearchAbort = controller;
      const seq = ++this.globalSearchSeq;
      const offset = reset ? 0 : this.globalSearchResults.length;
      if (reset) this.globalSearchLoading = true;
      else this.globalSearchLoadingMore = true;
      this.globalSearchError = false;
      try {
        const res = await fetch('/api/search?q=' + encodeURIComponent(q)
          + '&offset=' + offset + '&limit=50',
          { signal: controller.signal, cache: 'no-store' });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        if (seq !== this.globalSearchSeq) return;
        const rows = data.results || [];
        this.globalSearchResults = reset
          ? rows : this.globalSearchResults.concat(rows);
        this.globalSearchTotal = Number(data.total) || 0;
        this.globalSearchTruncated = !!data.truncated;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        if (seq !== this.globalSearchSeq) return;
        this.globalSearchError = true;
        if (reset) {
          this.globalSearchResults = [];
          this.globalSearchTotal = 0;
        }
      } finally {
        if (seq === this.globalSearchSeq) {
          this.globalSearchLoading = false;
          this.globalSearchLoadingMore = false;
        }
      }
    },

    loadMoreGlobalSearch() {
      if (!this.globalSearchLoadingMore) this.runGlobalSearch(false);
    },

    openGlobalSearchResult(r) {
      this.fileSearch = '';
      if (r.kind === 'folder') {
        this.highlightKey = '';
        this.cwd = r.key;
      } else {
        this.highlightKey = r.key;
        this.cwd = r.parent ? r.parent + '/' : '';
      }
      this.fetchFilesAdmin();
      if (this.highlightKey) {
        let tries = 0;
        const attempt = () => {
          const el = document.querySelector(
            '[data-highlight-key="'
            + CSS.escape(this.highlightKey) + '"]');
          if (el) {
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
            return;
          }
          if (++tries < 20) setTimeout(attempt, 150);
        };
        this.$nextTick(attempt);
      }
    },

    // 删除撤销：服务端待删队列（10 秒撤销窗），关页签/刷新不丢，
    // 到期服务端真删；撤销取消队列行。见 utils/pending-delete.ts。
    async pendingDeleteApi(body) {
      const res = await fetch('/api/admin/files/pending-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await this.readJson(res);
      return { ok: res.ok, status: res.status, data };
    },

    clearPendingDeleteTimers(pending) {
      if (!pending) return;
      clearTimeout(pending.timer);
      clearInterval(pending.tick);
    },

    // 倒计时与到期执行。注意：pending 赋进响应式 data 后读回的是
    // Vue3 代理对象，与原始对象恒等比较永远不相等（2026-12-30
    // 撤销条超时不消失根因），必须用 token 判同一项。
    armPendingDeleteTimer(pending, delayMs) {
      pending.token = pending.token
        || (Date.now() + '-' + Math.random());
      const token = pending.token;
      const deadline = pending.executeAfter
        || (Date.now() + Math.max(0, delayMs));
      pending.executeAfter = deadline;
      pending.remaining = Math.max(
        0, Math.ceil((deadline - Date.now()) / 1000));
      clearInterval(pending.tick);
      pending.tick = setInterval(() => {
        if (!this.pendingDelete
            || this.pendingDelete.token !== token) {
          clearInterval(pending.tick);
          return;
        }
        this.pendingDelete.remaining = Math.max(
          0, Math.ceil((deadline - Date.now()) / 1000));
      }, 250);
      pending.timer = setTimeout(async () => {
        clearInterval(pending.tick);
        if (!this.pendingDelete
            || this.pendingDelete.token !== token) return;
        this.pendingDelete = null;
        const r = await this.pendingDeleteApi(
          { action: 'execute-due' }).catch(() => null);
        this.fetchFilesAdmin();
        this.refreshOverview();
        this.syncSharesOverview();
        if (r && r.ok && !(r.data.failed || []).length) {
          this.actionOk = '已删除「' + pending.name + '」';
        } else {
          this.actionError = '删除执行失败，文件已恢复到列表';
        }
      }, Math.max(0, deadline - Date.now()));
    },

    async restorePendingDelete() {
      if (this.pendingDelete) return;
      try {
        const res = await fetch('/api/admin/files/pending-delete',
          { cache: 'no-store' });
        if (!res.ok) return;
        const data = await this.readJson(res);
        const all = data.pending || [];
        const rows = all.filter((r) => r.executeAfter > Date.now());
        if (!rows.length) {
          // 已过期不恢复撤销条，直接触发服务端真删。
          if (all.length) {
            this.pendingDeleteApi({ action: 'execute-due' })
              .catch(() => {});
          }
          return;
        }
        const first = rows[0];
        const pending = {
          name: first.key.replace(/\/+$/, '').split('/').pop(),
          ids: rows.map((r) => r.id),
          timer: null,
          tick: null,
          remaining: Math.max(
            0, Math.ceil((first.executeAfter - Date.now()) / 1000)),
          executeAfter: first.executeAfter,
        };
        this.pendingDelete = pending;
        this.armPendingDeleteTimer(
          pending, first.executeAfter - Date.now());
      } catch (e) {}
    },

    // 入队一项删除；失败返回 false（调用方恢复列表并报错）。
    async queuePendingDelete(name, key, kind) {
      if (this.pendingDelete) await this.flushPendingDelete();
      const r = await this.pendingDeleteApi({
        action: 'queue', items: [{ key, kind }],
      }).catch(() => null);
      if (!r || !r.ok || !(r.data.queued || []).length) {
        if (r && r.status === 401) {
          this.goLogin('登录已失效，请重新登录');
        } else if (r && r.data && r.data.error === 'protected_folder') {
          this.actionError = this.deleteFolderErrorText('protected_folder');
        } else {
          this.actionError = '删除失败，文件已恢复到列表';
        }
        this.fetchFilesAdmin();
        return false;
      }
      const queued = r.data.queued[0];
      const pending = {
        name, ids: [queued.id], timer: null, tick: null,
        remaining: Math.max(
          0, Math.ceil((queued.executeAfter - Date.now()) / 1000)),
        executeAfter: queued.executeAfter,
      };
      this.pendingDelete = pending;
      this.armPendingDeleteTimer(
        pending, queued.executeAfter - Date.now());
      this.refreshOverview();
      return true;
    },

    async flushPendingDelete() {
      const pending = this.pendingDelete;
      if (!pending) return;
      this.clearPendingDeleteTimers(pending);
      this.pendingDelete = null;
      const wait = Math.max(0,
        (pending.executeAfter || Date.now()) - Date.now());
      setTimeout(() => {
        this.pendingDeleteApi({ action: 'execute-due' })
          .then(() => {
            this.fetchFilesAdmin();
            this.refreshOverview();
            this.syncSharesOverview();
          })
          .catch(() => {});
      }, wait);
    },

    async undoPendingDelete() {
      const pending = this.pendingDelete;
      if (!pending) return;
      this.clearPendingDeleteTimers(pending);
      this.pendingDelete = null;
      if (pending.executeAfter
          && Date.now() >= pending.executeAfter) {
        // 已到点：撤销失效，触发真删。
        this.pendingDeleteApi({ action: 'execute-due' })
          .catch(() => {});
        this.actionError = '删除已执行，无法撤销';
        return;
      }
      const r = await this.pendingDeleteApi(
        { action: 'cancel', ids: pending.ids }).catch(() => null);
      this.fetchFilesAdmin();
      this.refreshOverview();
      if (r && r.ok && r.data.cancelled > 0) {
        this.actionOk = '已撤销删除「' + pending.name + '」';
      } else {
        this.actionError = '删除已执行，无法撤销';
      }
    },

    // 挂载配置：GET 全部提供商状态（Secret 只回 hasSecret）。
    async loadMounts() {
      if (this.mountLoading) return;
      this.mountLoading = true;
      this.mountError = '';
      try {
        const res = await fetch('/api/admin/mounts');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.mountError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.mountError = '加载失败，请重试';
          return;
        }
        const g = (data.providers || []).find((p) => p.id === 'google-drive');
        if (g) {
          this.mountGoogle = {
            enabled: !!g.enabled,
            clientId: g.clientId || '',
            clientSecret: '',
            redirectUri: g.redirectUri || '',
            scopes: Array.isArray(g.scopes) ? g.scopes : [],
            hasSecret: !!g.hasSecret,
          };
        }
      } catch (e) {
        this.mountError = '加载失败，请重试';
      } finally {
        this.mountLoading = false;
      }
    },

    // 保存某提供商的挂载配置：Secret 留空表示保持现有值。
    async saveMount(provider) {
      this.mountError = '';
      this.mountOk = '';
      this.mountSaving = true;
      try {
        const body = { provider };
        if (provider === 'google-drive') {
          body.enabled = !!this.mountGoogle.enabled;
          body.client_id = String(this.mountGoogle.clientId || '').trim();
          body.client_secret = String(this.mountGoogle.clientSecret || '');
          body.redirect_uri = String(this.mountGoogle.redirectUri || '').trim();
        }
        const res = await fetch('/api/admin/mounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.mountError = (data && data.error) || '保存失败，请重试';
          return;
        }
        if (provider === 'google-drive') {
          this.mountGoogle.clientSecret = '';
          this.mountGoogle.hasSecret = !!(data.provider && data.provider.hasSecret);
        }
        this.mountOk = '已保存';
        this.refreshOverview();
      } catch (e) {
        this.mountError = '保存失败，请重试';
      } finally {
        this.mountSaving = false;
      }
    },

    // Unix 秒时间戳 → 本地「YYYY-MM-DD HH:mm」。
    formatTime(ts) {
      if (!ts) return '';
      const d = new Date(ts * 1000);
      if (isNaN(d.getTime())) return '';
      const p = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    },

    formatSize(size) {
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      let i = 0;
      let v = Number(size) || 0;
      while (v >= 1024 && i < units.length - 1) {
        v /= 1024;
        i++;
      }
      return i === 0 ? `${Math.round(v)} B` : `${v.toFixed(1)} ${units[i]}`;
    },

    // 与前端一致：只显示文件夹最后一段（"Backup/" → "Backup"）
    folderDisplayName(f) {
      const m = (f || '').match(/.*?([^/]*)\/?$/);
      return m ? m[1] : f;
    },

    // 文件夹标记（"_$folder$"）是存储层内部对象：服务端各列表
    // 已过滤，这里再兜底一道，防服务端回归或缓存旧响应。
    withoutMarkerKeys(list) {
      return (list || []).filter((k) =>
        !String(k || '').split('/').includes('_$folder$'));
    },

    formatDate(t) {
      if (!t) return '—';
      const d = new Date(t);
      if (isNaN(d.getTime())) return '—';
      const p = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-'
        + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    },

    // ---- 文件 ----
    async fetchFilesAdmin() {
      // 请求序号 guard：快速连点文件夹时，旧响应后到直接丢弃。
      // 不加缓存：上传/改名/移动/删除后每次都重新请求，数据一定新鲜；
      // 加载时旧列表保留在界面上（见模板），只换新数据。
      // fetch 加 no-store：/api/children/ 不带显式 Cache-Control 时
      // 浏览器可能启发式缓存 GET 响应，删除后重拉会拿到含已删文件
      // 夹的旧列表（已删文件夹仍显示、点进去报「不存在」）；no-store
      // 保证每次重拉都直达服务端。
      const seq = ++this.adminFetchSeq;
      this.filesLoading = true;
      this.filesError = '';
      try {
        const res = await fetch(`/api/children/${this.cwd}`, { cache: 'no-store' });
        if (seq !== this.adminFetchSeq) return;
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        if (seq !== this.adminFetchSeq) return;
        // 文件夹标记（"_$folder$"）是存储层内部对象：服务端各列表
        // 已过滤，这里再兜底一道，防服务端回归或缓存旧响应。
        this.files = (data.value || []).filter((f) =>
          !String(f.key || '').split('/').includes('_$folder$'));
        this.folders = this.withoutMarkerKeys(data.folders);
      } catch (e) {
        if (seq !== this.adminFetchSeq) return;
        this.files = [];
        this.folders = [];
        this.filesError = '加载失败，请稍后重试';
      } finally {
        if (seq === this.adminFetchSeq) this.filesLoading = false;
      }
    },

    goUp() {
      this.cwd = this.cwd.replace(/[^\/]+\/$/, '');
      this.fileSearch = '';
      this.fetchFilesAdmin();
    },

    uploadStatusText(row) {
      if (row.status === 'queued') return '排队';
      if (row.status === 'uploading') return '上传中';
      if (row.status === 'done') return '成功';
      if (row.status === 'skipped') return '已存在，已跳过';
      if (row.status === 'cleaned') return '已清理';
      return '失败';
    },

    uploadErrorText(status, code) {
      if (status === 413 || code === 'upload_too_large') return '单文件超出上限';
      if (status === 429 || code === 'daily_quota_exceeded') {
        return '今日上传额度已满';
      }
      if (status === 507 || code === 'storage_quota_exceeded') {
        return '存储总量已满';
      }
      if (status === 403 || code === 'forbidden') return '无写权限';
      if (status === 401) return '登录失效';
      return '上传失败，请重试';
    },

    pickFiles() {
      const input = this.$refs.uploadInput;
      if (input) input.click();
    },

    pickFolder() {
      const input = this.$refs.uploadFolderInput;
      if (input) input.click();
    },

    onPickFiles() {
      const input = this.$refs.uploadInput;
      if (!input || !input.files) return;
      const items = Array.from(input.files)
        .map((file) => ({ file, relPath: file.name }));
      input.value = '';
      this.enqueueUploads(items);
    },

    onPickFolder() {
      const input = this.$refs.uploadFolderInput;
      if (!input || !input.files) return;
      const items = Array.from(input.files).map((file) => ({
        file,
        relPath: file.webkitRelativePath || file.name,
      }));
      input.value = '';
      this.enqueueUploads(items);
    },

    async onDropFiles(e) {
      if (this.uploading) return;
      const items = await filesFromDataTransfer(e.dataTransfer);
      if (items.length) this.enqueueUploads(items);
    },

    // Duplicate-skip (2026-12-27): same target path already on the
    // server, or repeated within this batch, is marked skipped and
    // never uploaded (no overwrite, no rename). Size differences are
    // noted on the row. Precheck runs at enqueue for instant queue
    // feedback and again at batch start; the server also refuses.
    enqueueUploads(items) {
      this.uploadSummary = '';
      this.uploadError = '';
      const cwd = this.cwd;
      const seen = new Set(this.uploadQueue
        .filter((row) => row.status === 'queued'
          || row.status === 'uploading' || row.status === 'done')
        .map((row) => row.key));
      const fresh = [];
      for (const { file, relPath } of items) {
        const cleanRel = String(relPath || file.name)
          .replace(/^\/+/, '');
        const key = cwd + cleanRel;
        this.uploadQueueSeq += 1;
        const row = {
          id: this.uploadQueueSeq,
          file,
          name: cleanRel,
          size: file.size,
          status: 'queued',
          loaded: 0,
          percent: 0,
          error: '',
          note: '',
          cleaned: false,
          existedBefore: null,
          key,
        };
        if (seen.has(key)) {
          row.status = 'skipped';
          row.note = '同批重复，只上传一次';
          row.percent = 100;
        } else {
          seen.add(key);
          fresh.push(row);
        }
        this.uploadQueue.push(row);
      }
      if (fresh.length) this.precheckUploadRows(fresh);
    },

    async precheckUploadRows(rows) {
      const existing = await checkExistingKeys(
        rows.map((row) => row.key));
      for (const row of rows) {
        // Mutate through the reactive queue entry: rows captured at
        // enqueue time are raw objects, and writing to them directly
        // bypasses Vue reactivity (queue would not repaint).
        const live = this.uploadQueue.find((r) => r.id === row.id)
          || row;
        if (!['queued', 'failed', 'cleaned'].includes(live.status)) {
          continue;
        }
        if (existing.has(live.key)) {
          this.markRowSkipped(live, existing.get(live.key));
        }
      }
    },

    markRowSkipped(row, existingSize) {
      row.status = 'skipped';
      row.loaded = 0;
      row.percent = 100;
      row.error = '';
      row.note = existingSize !== null && existingSize !== undefined
        && existingSize !== row.size
        ? '服务器已有同名文件（' + this.formatSize(existingSize)
          + '），与所选文件大小不同，未覆盖'
        : '服务器已有同名文件，未覆盖';
    },

    removeRow(row) {
      this.uploadQueue = this.uploadQueue.filter((item) => item.id !== row.id);
    },

    clearDoneRows() {
      this.uploadQueue = this.uploadQueue.filter(
        (row) => row.status !== 'done' && row.status !== 'skipped');
    },

    updateBatchProgress() {
      let loaded = 0;
      for (const row of this.uploadQueue) {
        if (!this.uploadBatchIds.includes(row.id)) continue;
        loaded += row.status === 'done' ? row.size : row.loaded;
      }
      this.uploadBatchLoaded = loaded;
    },

    // Admin upload via R2 multipart (same helper as the main frontend):
    // the old single-POST carried the whole file in one request, which
    // Cloudflare's edge rejects with 413 once the body exceeds the plan
    // limit (100 MB on Free/Pro) — long before the configured per-file
    // cap (500 MB) is ever evaluated. Chunking at 50 MB keeps every
    // request under that edge ceiling with margin; the server still
    // enforces the configured per-file/daily/total caps at create and
    // at complete time, so quota behavior is unchanged.
    async uploadOneFile(row) {
      const key = row.key || (this.cwd + row.file.name);
      try {
        await multipartUpload(key, row.file, {
          chunkSize: 50 * 1000 * 1000,
          onUploadProgress: (e) => {
            row.loaded = e.loaded;
            row.percent = row.size
              ? Math.min(100, Math.round((e.loaded / row.size) * 100))
              : 0;
            this.updateBatchProgress();
          },
        });
        row.status = 'done';
        row.loaded = row.size;
        row.percent = 100;
        row.error = '';
        row.note = '';
        row.key = key;
        this.updateBatchProgress();
        // Album tiers in the background; never blocks the queue.
        uploadAlbumThumbs(key, row.size, row.file, row.file.name);
        return 'done';
      } catch (err) {
        const status = err && (err.status
          || (err.response && err.response.status)) || 0;
        const code = err && err.data ? err.data.error
          : (err && err.response && err.response.data
            ? err.response.data.error : '');
        if (status === 409 || code === 'already_exists') {
          const existingSize = err && err.data
            ? err.data.existingSize : null;
          this.markRowSkipped(row, existingSize);
          return 'skipped';
        }
        if (status === 401) {
          this.uploadLoginExpired = true;
          this.goLogin('登录已失效，请重新登录');
          row.status = 'failed';
          row.error = '登录失效';
          return 'failed';
        }
        row.status = 'failed';
        row.error = this.uploadErrorText(status, code);
        return 'failed';
      }
    },

    async autoCleanupRow(row) {
      // Only clean when the failed attempt reported where it wrote:
      // without a key and existedBefore flag, cleanup could target the
      // wrong object, so it is skipped and the row stays retryable.
      if (!row.key || typeof row.existedBefore !== 'boolean') {
        row.note = '可重试';
        return;
      }
      try {
        const res = await fetch('/api/admin/files/cleanup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            key: row.key,
            existedBefore: row.existedBefore,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          row.note = '可重试';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          row.note = '清理失败，可重试';
          return;
        }
        if (data.deletedObject || data.deletedReservations) {
          row.status = 'cleaned';
          row.cleaned = true;
          row.note = '已清理残留，可重试';
        } else if (data.reason === 'has_ledger') {
          row.note = '已有账本记录，对象与账本未动，可重试';
        } else if (data.reason === 'existed_before') {
          row.note = '上传前文件已存在，未动旧文件，可重试';
        } else {
          row.note = '无残留，可重试';
        }
      } catch (e) {
        row.note = '清理失败，可重试';
      }
    },

    async runUploadRows(rows) {
      if (this.uploading) return null;
      this.uploading = true;
      this.uploadError = '';
      this.uploadSummary = '';
      this.uploadLoginExpired = false;
      // Batch precheck first: existing targets are skipped without
      // sending a byte; only the rest enter the transfer totals.
      await this.precheckUploadRows(rows);
      const todo = rows.filter((row) => row.status === 'queued'
        || row.status === 'failed' || row.status === 'cleaned');
      let skipped = rows.length - todo.length;
      this.uploadBatchIds = todo.map((row) => row.id);
      this.uploadBatchTotal = todo.reduce((sum, row) => sum + row.size, 0);
      this.uploadBatchCount = todo.length;
      this.uploadBatchIndex = 0;
      this.uploadBatchLoaded = 0;
      let ok = 0;
      let fail = 0;
      for (const row of todo) {
        if (this.uploadLoginExpired) break;
        this.uploadBatchIndex += 1;
        row.status = 'uploading';
        row.loaded = 0;
        row.percent = 0;
        row.error = '';
        row.note = '';
        row.cleaned = false;
        const result = await this.uploadOneFile(row);
        if (this.uploadLoginExpired) break;
        if (result === 'done') {
          ok += 1;
        } else if (result === 'skipped') {
          skipped += 1;
        } else {
          fail += 1;
          await this.autoCleanupRow(row);
        }
        this.updateBatchProgress();
      }
      this.uploading = false;
      if (!this.uploadLoginExpired) {
        this.uploadError = '';
        this.uploadSummary = ok + ' 个成功，' + skipped
          + ' 个已存在跳过，' + fail + ' 个失败';
        if (ok) {
          this.fetchFilesAdmin();
          this.refreshOverview();
        }
      }
      return { ok, skipped, fail };
    },

    async startUploadBatch() {
      // Skipped rows ride along so the batch summary counts them.
      const rows = this.uploadQueue.filter((row) => row.status === 'queued'
        || row.status === 'failed' || row.status === 'cleaned'
        || row.status === 'skipped');
      if (!rows.length) {
        this.uploadSummary = '';
        this.uploadError = '没有可上传的文件，请先选择文件';
        return;
      }
      await this.runUploadRows(rows);
    },

    async retryRow(row) {
      await this.runUploadRows([row]);
    },

    async retryAllFailed() {
      const rows = this.uploadQueue.filter((row) => row.status === 'failed'
        || row.status === 'cleaned');
      if (rows.length) await this.runUploadRows(rows);
    },

    async cleanAndRetryRow(row) {
      if (this.uploading) return;
      if (row.key && typeof row.existedBefore === 'boolean') {
        try {
          const res = await fetch('/api/admin/files/cleanup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              key: row.key,
              existedBefore: row.existedBefore,
            }),
          });
          if (res.status === 401) {
            this.goLogin('登录已失效，请重新登录');
            return;
          }
        } catch (e) {
          // 清理失败仍继续重试：新上传会重新判断并回滚自身残留。
        }
      }
      await this.runUploadRows([row]);
    },

    async adminFileAction(body) {
      this.actionError = '';
      this.actionOk = '';
      try {
        const res = await fetch('/api/admin/files/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return false;
        }
        if (!res.ok) {
          const data = await this.readJson(res);
          this.actionError = data.error ? `操作失败：${data.error}` : '操作失败，请重试';
          return false;
        }
        return true;
      } catch (e) {
        this.actionError = '操作失败，请重试';
        return false;
      }
    },

    deleteItem(key) {
      const name = key.split('/').pop();
      this.openConfirmDialog({
        title: '删除文件',
        body: '确定删除「' + name + '」吗？删除后 10 秒内可撤销。',
        confirmText: '删除',
        danger: true,
        onConfirm: async () => {
          this.files = this.files.filter((f) => f.key !== key);
          this.globalSearchResults = this.globalSearchResults
            .filter((r) => r.key !== key);
          await this.queuePendingDelete(name, key, 'file');
          return true;
        },
      });
    },

    renameItem(key) {
      this.renameDialog = { kind: 'file', key,
        name: key.split('/').pop(), error: '', busy: false };
      this.focusRenameInput();
    },

    // 文件夹同级改名：只改最后一段，不跨目录移动。f 带尾斜杠
    // （如 "docs/sub/"），后端 key/target 不带尾斜杠。
    renameFolder(prefix) {
      this.renameDialog = { kind: 'folder', prefix,
        name: this.folderDisplayName(prefix), error: '', busy: false };
      this.focusRenameInput();
    },

    focusRenameInput() {
      this.$nextTick(() => {
        const el = this.$refs.renameInput;
        if (el) { el.focus(); el.select(); }
      });
    },

    closeRenameDialog() {
      if (this.renameDialog && this.renameDialog.busy) return;
      this.renameDialog = null;
    },

    async submitRename() {
      const dlg = this.renameDialog;
      if (!dlg || dlg.busy) return;
      const name = (dlg.name || '').trim();
      if (!name) { dlg.error = '名称不能为空'; return; }
      if (name.includes('/') || name.includes('\\')) {
        dlg.error = '名称不能包含 / 或 \\';
        return;
      }
      if (name === '.' || name === '..') {
        dlg.error = '名称不能是 . 或 ..';
        return;
      }
      const siblings = dlg.kind === 'folder'
        ? this.folders.map((f) => this.folderDisplayName(f))
        : this.files.map((f) => f.key.split('/').pop());
      const current = dlg.kind === 'folder'
        ? this.folderDisplayName(dlg.prefix) : dlg.key.split('/').pop();
      if (name !== current && siblings.includes(name)) {
        dlg.error = '当前目录已有同名' + (dlg.kind === 'folder' ? '文件夹' : '文件');
        return;
      }
      if (name === current) { this.renameDialog = null; return; }
      dlg.busy = true;
      dlg.error = '';
      let body;
      if (dlg.kind === 'folder') {
        const folder = dlg.prefix.replace(/\/$/, '');
        const parent = folder.slice(0, folder.length
          - folder.split('/').pop().length);
        body = { action: 'rename-folder', key: folder, target: parent + name };
      } else {
        const dir = dlg.key.slice(0,
          dlg.key.length - dlg.key.split('/').pop().length);
        body = { action: 'rename', key: dlg.key, target: dir + name };
      }
      const ok = await this.adminFileAction(body);
      if (!ok) {
        dlg.busy = false;
        dlg.error = this.actionError || '改名失败，请重试';
        this.actionError = '';
        return;
      }
      this.renameDialog = null;
      this.actionOk = '已改名';
      this.fetchFilesAdmin();
    },

    // 删除文件夹：先向后端预览（只计数、不删除），把真实对象数
    // 与关联的分享/权限/保护写进确认框；确认后才真正递归删除。
    // 受保护的文件夹后端直接拒绝，前端据此提示先去取消保护。
    async deleteFolderPreview(key) {
      this.actionError = '';
      try {
        const res = await fetch('/api/admin/files/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete-folder', key, preview: true }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return null;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.actionError = this.deleteFolderErrorText(data && data.error);
          return null;
        }
        return data;
      } catch (e) {
        this.actionError = '操作失败，请重试';
        return null;
      }
    },

    deleteFolderErrorText(code) {
      if (code === 'protected_folder') {
        return '该文件夹受保护，删除前请先在「受保护文件夹」页取消保护';
      }
      if (code === 'not_found') return '文件夹不存在或已被删除';
      if (code === 'forbidden') return '没有删除权限';
      if (code === 'invalid_key') return '文件夹路径无效';
      return code ? `操作失败：${code}` : '操作失败，请重试';
    },

    // 删除文件夹：先向后端预览（只计数、不删除），把真实对象数
    // 与关联的分享/权限/保护写进自定义确认框；点「删除」后才真正
    // 递归删除。受保护的文件夹后端直接拒绝，前端据此提示先去取消保护。
    async deleteFolder(prefix) {
      const folder = prefix.replace(/\/$/, '');
      const name = this.folderDisplayName(prefix);
      const info = await this.deleteFolderPreview(folder);
      if (!info) return;
      this.deleteConfirmBusy = false;
      this.deleteConfirm = { folder, name, info };
    },

    closeDeleteConfirm() {
      if (this.deleteConfirmBusy) return;
      this.deleteConfirm = null;
    },

    async confirmDeleteFolder() {
      const pending = this.deleteConfirm;
      if (!pending || this.deleteConfirmBusy) return;
      this.deleteConfirm = null;
      const key = pending.folder + '/';
      this.folders = (this.folders || []).filter((f) => f !== key);
      this.globalSearchResults = this.globalSearchResults
        .filter((r) => r.key !== key);
      await this.queuePendingDelete(pending.name, pending.folder, 'folder');
    },

    // 移动目标走文件夹选择器：选中文件夹即目标，根目录选项对应留空；
    // 取消不做任何事。目标文件名由确认时拼接。
    moveItem(key) {
      this.pickerMoveKey = key;
      this.openPicker('move');
    },

    async mkdirItem() {
      const name = (this.newFolderName || '').trim();
      if (!name) {
        this.actionError = '请先输入文件夹名称';
        return;
      }
      if (await this.adminFileAction({ action: 'mkdir',
      key: this.cwd + name + '/' })) {
        this.actionOk = '文件夹已创建';
        this.newFolderName = '';
        this.fetchFilesAdmin();
        this.refreshOverview();
      }
    },

    // 复制反馈统一走 main.mjs 共享 toast（与前台同款双皮肤惊喜提示）；
    // shareOk/actionOk 行内文字保留备查，但不再是唯一反馈（可能在视口外）。
    async copyWithToast(text, successText, sub) {
      const ok = await copyTextToClipboard(text);
      if (ok) showPanToast(successText, 'success', sub || '粘贴即可分享');
      return ok;
    },

    // 需先请求接口再复制的入口：点击同步阶段 beginClipboardCopy()
    // 锚定手势（iOS await 后写剪贴板会被拒），pending 提示立刻可见，
    // 成功后同一提示变形。run(gesture, toast) 负责请求与 complete/cancel。
    async copyShortLink(target) {
      if (!this.shortenEnabled) return;
      this.actionError = '';
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成短链…', '马上就好');
      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target }),
        });
        const data = await this.readJson(res);
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok || !data.shortLink) {
          gesture.cancel();
          this.actionError = data.error ? `复制短链失败：${data.error}` : '复制短链失败，请重试';
          toast.error('复制短链失败', '请稍后重试');
          return;
        }
        if (await gesture.complete(data.shortLink)) {
          this.actionOk = data.degraded
            ? (data.warning || '短链服务暂不可用，已复制长链')
              + '：' + data.shortLink
            : '短链已复制：' + data.shortLink;
          if (data.degraded) {
            toast.warning(data.warning || '短链服务暂不可用，已复制长链', '粘贴即可分享');
          } else {
            toast.success('短链已复制', '粘贴即可分享');
          }
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy(data.degraded
            ? '长链地址（短链服务暂不可用，请手动复制）：'
            : '短链地址（请手动复制）：', data.shortLink);
        }
      } catch (e) {
        gesture.cancel();
        this.actionError = '复制短链失败，请重试';
        toast.error('复制短链失败', '请稍后重试');
      }
    },

    // ---- 受保护文件夹 ----
    async loadProtection() {
      this.protError = '';
      this.protOk = '';
      this.protCorrupted = false;
      try {
        const res = await fetch('/api/auth/protection');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.protError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.protError = '加载失败，请重试';
          return;
        }
        this.protList = data.protected || [];
        this.protSeq++;
        if (data.corrupted) this.protCorrupted = true;
      } catch (e) {
        this.protError = '加载失败，请重试';
      }
    },

    // 受保护列表的唯一写入口：PUT 后以服务端返回为准，失败时从服务端重载，
    // 列表永远只反映已落盘的状态，不存在“本地改了、服务端没存”的中间态。
    async putProtection(next) {
      const res = await fetch('/api/auth/protection', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ protected: next }),
      });
      if (res.status === 401) {
        this.goLogin('登录已失效，请重新登录');
        return null;
      }
      const data = await this.readJson(res);
      if (!res.ok) {
        return { error: data.error ? `保存失败：${data.error}` : '保存失败，请重试' };
      }
      return { protected: data.protected || next };
    },

    // 增加保护只接受选择器给的前缀（已是文件夹前缀、末尾带 /）；不再手输。
    async addProtection(picked) {
      if (this.protBusy) return;
      const prefix = picked || '';
      if (!prefix) {
        this.protError = '请先选择文件夹';
        return;
      }
      if (this.protList.includes(prefix)) {
        this.protError = '';
        this.protOk = '该文件夹已在受保护列表中，无需重复添加';
        return;
      }
      this.protError = '';
      this.protOk = '';
      this.protBusy = true;
      try {
        const result = await this.putProtection([...this.protList, prefix]);
        if (!result) return;
        if (result.error) {
          await this.loadProtection();
          this.protError = result.error;
          return;
        }
        this.protList = result.protected;
        this.protCorrupted = false;
        if (this.protList.includes(prefix)) {
          this.protOk = `已保存：${prefix} 已受保护`;
          this.protPick = '';
          this.loadProtFolders();
        } else {
          this.protError = '保存后服务端未包含该前缀，请检查格式';
        }
      } catch (e) {
        await this.loadProtection();
        this.protError = '保存失败，请重试';
      } finally {
        this.protBusy = false;
      }
    },

    // 受保护页的顶层文件夹：与文件页同源（GET /api/children/ 根目录），不新增接口。
    // 失败时不阻塞：已保护前缀仍进“其他”组继续用勾选管理。
    async loadProtFolders() {
      this.protFoldersLoading = true;
      this.protFoldersError = '';
      try {
        const res = await fetch('/api/children/');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        this.protTopFolders = this.withoutMarkerKeys(data.folders);
        this.resetProtTree();
      } catch (e) {
        this.protTopFolders = [];
        this.resetProtTree();
        this.protFoldersError = '文件夹列表加载失败，仍可管理已保护前缀';
      } finally {
        this.protFoldersLoading = false;
      }
    },

    // 树状态复位：根目录重载时可见行回到顶层，缓存与失败态一并清掉。
    resetProtTree() {
      this.protTreeRows = this.protTopFolders.map((f) => ({ kind: 'folder',
      prefix: f,
      depth: 0,
      key: f }));
      this.protTreeChildren = {};
      this.protTreeExpanded = {};
      this.protTreeLoading = {};
      this.protTreeFailed = [];
    },

    // 该前缀是否被某个祖先前缀覆盖（精确前缀本身不算，勾选态另由 isProtected 判定）。
    isCoveredByAncestor(prefix) {
      return this.protList.some((p) => p !== prefix && prefix.startsWith(p));
    },

    // 展开/折叠：子文件夹按需拉取并缓存；折叠收起全部后代行并把后代展开态复位，
    // 使再次展开时从缓存重建，不出现“展开符已开但子行缺失”的错位。
    async toggleTreeNode(row) {
      const prefix = row.prefix;
      if (this.protTreeLoading[prefix]) return;
      if (this.protTreeExpanded[prefix]) {
        const idx = this.protTreeRows.findIndex((r) => r.key === row.key);
        if (idx >= 0) {
          let end = idx + 1;
          while (end < this.protTreeRows.length
          && this.protTreeRows[end].depth > row.depth) {
            if (this.protTreeRows[end].kind === 'folder') this
            .protTreeExpanded[this.protTreeRows[end].prefix] = false;
            end++;
          }
          this.protTreeRows.splice(idx + 1, end - (idx + 1));
        }
        this.protTreeExpanded[prefix] = false;
        return;
      }
      const cached = this.protTreeChildren[prefix];
      if (cached) {
        this.protTreeExpanded[prefix] = true;
        this.insertTreeChildren(row, cached);
        return;
      }
      this.protTreeLoading[prefix] = true;
      this.protTreeFailed = this.protTreeFailed.filter((f) => f !== prefix);
      try {
        const res = await fetch(`/api/children/${prefix}`);
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        const children = this.withoutMarkerKeys(data.folders);
        this.protTreeChildren[prefix] = children;
        this.protTreeExpanded[prefix] = true;
        this.insertTreeChildren(row, children);
      } catch (e) {
        if (!this.protTreeFailed.includes(prefix)) this
        .protTreeFailed
        .push(prefix);
      } finally {
        this.protTreeLoading[prefix] = false;
      }
    },

    insertTreeChildren(row, children) {
      const idx = this.protTreeRows.findIndex((r) => r.key === row.key);
      if (idx < 0) return;
      const rows = children.length
        ? children.map((c) => ({ kind: 'folder',
        prefix: c,
        depth: row.depth + 1,
        key: c }))
        : [{ kind: 'empty',
        parent: row.prefix,
        depth: row.depth + 1,
        key: 'empty:' + row.prefix }];
      this.protTreeRows.splice(idx + 1, 0, ...rows);
    },

    isProtected(prefix) {
      return this.protList.includes(prefix);
    },

    // 勾选即自动保存：与旧的增加/删除共用唯一写入口 putProtection，
    // 成功回显具体对象，失败时错误可见并从服务端重载回真相（勾选框随服务端状态复原）。
    async toggleProtection(prefix, on) {
      if (this.protBusy) return;
      const already = this.protList.includes(prefix);
      if (on === already) return;
      const next = on ? [...this.protList,
      prefix] : this.protList.filter((x) => x !== prefix);
      this.protError = '';
      this.protOk = '';
      this.protBusy = true;
      try {
        const result = await this.putProtection(next);
        if (!result) return;
        if (result.error) {
          await this.loadProtection();
          this.protError = result.error;
          return;
        }
        this.protList = result.protected;
        this.protCorrupted = false;
        if (on) {
          this.protOk = `已保存：${prefix} 已受保护`;
        } else if (this.isCoveredByAncestor(prefix)) {
          this.protOk = `已保存：已取消保护 ${prefix}（仍由父级覆盖）`;
        } else {
          this.protOk = `已保存：已取消保护 ${prefix}`;
        }
      } catch (e) {
        await this.loadProtection();
        this.protError = '保存失败，请重试';
      } finally {
        this.protBusy = false;
      }
    },

    // 仅配置损坏时出现：把当前列表原样写回服务端，覆盖损坏的配置。
    async repairProtection() {
      if (this.protBusy) return;
      this.protError = '';
      this.protOk = '';
      this.protBusy = true;
      try {
        const result = await this.putProtection(this.protList);
        if (!result) return;
        if (result.error) {
          await this.loadProtection();
          this.protError = result.error;
          return;
        }
        this.protList = result.protected;
        this.protCorrupted = false;
        this.protOk = '已用当前列表覆盖修复';
      } catch (e) {
        await this.loadProtection();
        this.protError = '保存失败，请重试';
      } finally {
        this.protBusy = false;
      }
    },

    // ---- 文件夹选择器（受保护增加、分享、规则、移动共用） ----
    openPicker(target) {
      this.pickerTarget = target;
      if (target !== 'move') this.pickerMoveKey = '';
      // 预选调用方当前值：分享/规则是表单值，移动是当前目录，新增保护无预选。
      if (target === 'share') this.pickerSelected = this.shareForm.prefix;
      else if (target === 'rule') this.pickerMulti = [...this.newRule.prefixes];
      else if (target === 'move') this.pickerSelected = this.cwd;
      else this.pickerSelected = '';
      this.pickerSearch = '';
      this.pickerOpen = true;
      this.loadPickerRoot();
    },

    closePicker() {
      this.pickerOpen = false;
      this.pickerTarget = '';
    },

    // 选择器根目录独立拉取（与受保护树互不干扰）：受保护树根加载失败时，
    // 选择器仍可自己重试，不依赖受保护页的状态。
    async loadPickerRoot() {
      this.pickerRootLoading = true;
      this.pickerRootError = '';
      try {
        const res = await fetch('/api/children/');
        if (res.status === 401) {
          this.closePicker();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        this.pickerTopFolders = data.folders || [];
        this.pickerRows = this.pickerTopFolders.map((f) => ({ kind: 'folder',
        prefix: f,
        depth: 0,
        key: f }));
        this.pickerChildren = {};
        this.pickerExpanded = {};
        this.pickerLoading = {};
        this.pickerFailed = [];
      } catch (e) {
        this.pickerTopFolders = [];
        this.pickerRows = [];
        this.pickerRootError = '文件夹列表加载失败，请重试';
      } finally {
        this.pickerRootLoading = false;
      }
    },

    // 与受保护树同一套懒加载套路：展开按需拉子文件夹并缓存；折叠收起全部
    // 后代行并把后代展开态复位，使再次展开时从缓存重建。
    async togglePickerNode(row) {
      const prefix = row.prefix;
      if (this.pickerLoading[prefix]) return;
      if (this.pickerExpanded[prefix]) {
        const idx = this.pickerRows.findIndex((r) => r.key === row.key);
        if (idx >= 0) {
          let end = idx + 1;
          while (end < this.pickerRows.length
          && this.pickerRows[end].depth > row.depth) {
            if (this.pickerRows[end].kind === 'folder') this
            .pickerExpanded[this.pickerRows[end].prefix] = false;
            end++;
          }
          this.pickerRows.splice(idx + 1, end - (idx + 1));
        }
        this.pickerExpanded[prefix] = false;
        return;
      }
      const cached = this.pickerChildren[prefix];
      if (cached) {
        this.pickerExpanded[prefix] = true;
        this.insertPickerChildren(row, cached);
        return;
      }
      this.pickerLoading[prefix] = true;
      this.pickerFailed = this.pickerFailed.filter((f) => f !== prefix);
      try {
        const res = await fetch(`/api/children/${prefix}`);
        if (res.status === 401) {
          this.closePicker();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        const children = this.withoutMarkerKeys(data.folders);
        this.pickerChildren[prefix] = children;
        this.pickerExpanded[prefix] = true;
        this.insertPickerChildren(row, children);
      } catch (e) {
        if (!this.pickerFailed.includes(prefix)) this.pickerFailed.push(prefix);
      } finally {
        this.pickerLoading[prefix] = false;
      }
    },

    insertPickerChildren(row, children) {
      const idx = this.pickerRows.findIndex((r) => r.key === row.key);
      if (idx < 0) return;
      const rows = children.length
        ? children.map((c) => ({ kind: 'folder',
        prefix: c,
        depth: row.depth + 1,
        key: c }))
        : [{ kind: 'empty',
        parent: row.prefix,
        depth: row.depth + 1,
        key: 'empty:' + row.prefix }];
      this.pickerRows.splice(idx + 1, 0, ...rows);
    },

    // 确认才写回：取消不改任何值。移动目标直接执行，其余三处只写回表单字段。
    async confirmPicker() {
      const target = this.pickerTarget;
      const selected = this.pickerSelected;
      this.closePicker();
      if (target === 'protection') {
        this.protPick = selected;
      } else if (target === 'share') {
        this.shareForm.prefix = selected;
      } else if (target === 'rule') {
        this.newRule.prefixes = [...this.pickerMulti];
      } else if (target === 'move') {
        await this.confirmMove();
      }
    },

    async confirmMove() {
      const key = this.pickerMoveKey;
      if (!key) return;
      const target = (this.pickerSelected || '') + key.split('/').pop();
      if (await this.adminFileAction({ action: 'move', key, target })) {
        this.actionOk = '已移动';
        this.fetchFilesAdmin();
      }
    },

    // ---- WebDAV ----
    async loadDav() {
      this.davError = '';
      this.davOk = '';
      try {
        const res = await fetch('/api/admin/dav-settings');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.davError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.davError = '加载失败，请重试';
          return;
        }
        this.davEnabled = !!data.enabled;
      } catch (e) {
        this.davError = '加载失败，请重试';
      }
    },

    async saveDav() {
      this.davSwitchBusy = true;
      this.davError = '';
      this.davOk = '';
      try {
        const res = await fetch('/api/admin/dav-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: !!this.davEnabled }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.davError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.davEnabled = !!data.enabled;
        this.davOk = this.davEnabled ? 'WebDAV 已开启' : 'WebDAV 已关闭，DAV 接口会拒绝请求';
      } catch (e) {
        this.davError = '保存失败，请重试';
      } finally {
        this.davSwitchBusy = false;
      }
    },

    // 手动复制兜底框：剪贴板两种写法都失败时用（替代 window.prompt，
    // prompt 在微信等内置浏览器里常被屏蔽、点完无反应）。
    openManualCopy(title, text) {
      this.manualCopyTitle = title;
      this.manualCopyText = text;
      this.showManualCopy = true;
      this.$nextTick(() => {
        const el = this.$refs.manualCopyInput;
        if (el) {
          el.focus();
          el.select();
          try {
            el.setSelectionRange(0, text.length);
          } catch (e) {}
        }
      });
    },

    closeManualCopy() {
      this.showManualCopy = false;
      this.manualCopyTitle = '';
      this.manualCopyText = '';
    },

    async copyDavAddr() {
      this.davCopyOk = '';
      if (await this.copyWithToast(this.davAddr, 'WebDAV 地址已复制', '粘贴即可使用')) {
        this.davCopyOk = '已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('WebDAV 地址（请手动复制）：', this.davAddr);
      }
    },

    // ---- 短链 ----
    async loadShorten() {
      this.shortenError = '';
      this.shortenOk = '';
      try {
        const res = await fetch('/api/admin/shorten-settings');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.shortenError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shortenError = '加载失败，请重试';
          return;
        }
        this.shortenEnabled = data.enabled !== false;
        this.shortenBaseUrl = data.baseUrl || '';
        this.shortenHasToken = !!data.hasToken;
        this.shortenConfigured = !!data.configured;
        this.shortenSource = data.source || 'none';
        this.shortenCorrupted = !!data.corrupted;
        this.shortenToken = '';
      } catch (e) {
        this.shortenError = '加载失败，请重试';
      }
    },

    // 只保存总开关：不碰服务地址与 Token 输入框（勾选即立即生效）。
    async saveShortenEnabled() {
      if (this.shortenSwitchBusy) return;
      this.shortenSwitchBusy = true;
      this.shortenError = '';
      this.shortenOk = '';
      try {
        const res = await fetch('/api/admin/shorten-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: this.shortenEnabled }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shortenError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.shortenEnabled = data.enabled !== false;
        this.shortenOk = this.shortenEnabled ? '短链功能已开启' : '短链功能已关闭，全部短链入口已隐藏';
      } catch (e) {
        this.shortenError = '保存失败，请重试';
      }
    },

    async saveShorten() {
      this.shortenError = '';
      this.shortenOk = '';
      try {
        const res = await fetch('/api/admin/shorten-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baseUrl: (this.shortenBaseUrl || '').trim(),
          token: this.shortenToken || '',
            enabled: this.shortenEnabled }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shortenError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.shortenEnabled = data.enabled !== false;
        this.shortenBaseUrl = data.baseUrl || '';
        this.shortenHasToken = !!data.hasToken;
        this.shortenConfigured = !!data.configured;
        this.shortenSource = data.source || 'none';
        this.shortenCorrupted = !!data.corrupted;
        this.shortenToken = '';
        if (data.configured) {
          this.shortenOk = '已保存，后台配置已生效';
        } else if (data.source === 'env') {
          this.shortenOk = '已保存，后台未配齐，当前仍沿用环境变量';
        } else {
          this.shortenOk = '已保存，但后台未配齐且无环境变量，短链仍未配置';
        }
      } catch (e) {
        this.shortenError = '保存失败，请重试';
      } finally {
        this.shortenSwitchBusy = false;
      }
    },

    // ---- 上传限制 ----
    async loadLimits() {
      this.limitError = '';
      this.limitOk = '';
      try {
        const res = await fetch('/api/admin/upload-limits');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.limitError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.limitError = '加载失败，请重试';
          return;
        }
        this.limitMaxFile = data.max_file_mb;
        this.limitDaily = data.daily_mb;
        this.limitTotal = data.total_mb;
        this.limitExpiry = data.expiry_hours;
      } catch (e) {
        this.limitError = '加载失败，请重试';
      }
    },

    async saveLimits() {
      this.limitError = '';
      this.limitOk = '';
      try {
        const res = await fetch('/api/admin/upload-limits', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            max_file_mb: this.limitMaxFile,
            daily_mb: this.limitDaily,
            total_mb: this.limitTotal,
            expiry_hours: this.limitExpiry,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.limitError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.limitMaxFile = data.max_file_mb;
        this.limitDaily = data.daily_mb;
        this.limitTotal = data.total_mb;
        this.limitExpiry = data.expiry_hours;
        this.limitOk = '已保存，上传限制已生效';
      } catch (e) {
        this.limitError = '保存失败，请重试';
      }
    },

    // ---- 分享 ----
    shareFolder(prefix) {
      this.shareForm.prefix = prefix;
      this.shareResult = null;
      this.shareOk = '';
      this.switchTab('shares');
    },

    shareLinkOf(s) {
      return window.location.origin + '/s/' + s.slug;
    },

    // 分享目标真实类型：服务端 kind 为准（扩展名推断 + R2 head
    // 精修）；旧缓存无 kind 时按扩展名兜底。prefix 恒以 / 结尾，
    // 不能用它判断文件夹（文件分享也带尾斜杠）。
    shareIsFolder(s) {
      if (s.kind === 'file') return false;
      if (s.kind === 'folder') return true;
      const name = String(s.prefix || '').replace(/\/+$/, '')
        .split('/').pop() || '';
      return !/\.[A-Za-z0-9]{1,10}$/.test(name);
    },

    shareTypeLabel(s) {
      if (s.typeLabel) return s.typeLabel;
      return this.shareIsFolder(s) ? '文件夹' : '文件';
    },

    statsContentType(r) {
      return resolveFileType(r.name || r.key || '', r.contentType || '')
        .contentType;
    },

    // 排行悬浮预览：图片用 640w 缩略图（无缩略图回落原图，
    // HEIC 浏览器解不了且无缩略图时不预览）；视频只用海报帧。
    statsPreviewSrc(r) {
      if (!r || r.kind === 'folder' || !r.key) return '';
      const media = albumMediaKind(r.name || r.key);
      if (!media) return '';
      if (r.previewThumb) return r.previewThumb;
      if (media !== 'photo') return '';
      if (/\.(heic|heif|tif|tiff)$/i.test(r.name || r.key)) return '';
      return '/raw/' + r.key.split('/').map(encodeURIComponent).join('/');
    },
    statsPreviewPos(e) {
      const w = 264, h = 300, pad = 12;
      let x = e.clientX + 18, y = e.clientY - 40;
      if (x + w > window.innerWidth - pad) x = e.clientX - w - 18;
      x = Math.max(pad, x);
      y = Math.max(pad, Math.min(y, window.innerHeight - h - pad));
      return { x, y };
    },
    statsPreviewEnter(r, e) {
      if (this.statsPreviewPinned) return;
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const src = this.statsPreviewSrc(r);
      if (!src) return;
      this.statsPreview = { src, name: r.name || '', ...this.statsPreviewPos(e) };
    },
    statsPreviewMove(e) {
      if (!this.statsPreview || this.statsPreviewPinned) return;
      Object.assign(this.statsPreview, this.statsPreviewPos(e));
    },
    statsPreviewLeave() {
      if (!this.statsPreviewPinned) this.statsPreview = null;
    },
    statsPreviewToggle(r, e) {
      const src = this.statsPreviewSrc(r);
      if (!src) return;
      if (this.statsPreviewPinned && this.statsPreview
        && this.statsPreview.src === src) {
        this.statsPreviewClose();
        return;
      }
      this.statsPreviewPinned = true;
      this.statsPreview = { src, name: r.name || '', x: 0, y: 0 };
    },
    statsPreviewClose() {
      this.statsPreview = null;
      this.statsPreviewPinned = false;
    },
    statsPreviewError() {
      // 加载失败静默消失，不破版、不报错。
      this.statsPreviewClose();
    },

    shareTitle(s) {
      const clean = String(s.prefix || '').replace(/\/+$/, '');
      if (!clean) return '根目录';
      return clean.split('/').pop() || clean;
    },

    shareParent(s) {
      const clean = String(s.prefix || '').replace(/\/+$/, '');
      const parts = clean.split('/').filter(Boolean);
      if (parts.length <= 1) return this.shareTypeLabel(s) + ' · 根目录';
      return this.shareTypeLabel(s) + ' · '
        + parts.slice(0, -1).join(' / ');
    },

    toggleShareMenu(s) {
      this.shareMenuSlug = this.shareMenuSlug === s.slug ? null : s.slug;
    },

    shareExpiryText(s) {
      if (!s.expiresAt) return '永久有效';
      return '有效期至 ' + this.formatTime(s.expiresAt);
    },

    // 分享结果链接校验：shareUrl 缺失/异常时用 slug 拼，
    // 两者都缺返回 null，界面显示错误而非 undefined 坏链接。
    normalizeShareResult(data) {
      if (!data || typeof data !== 'object') return null;
      const slugOk = typeof data.slug === 'string'
        && /^[A-Za-z0-9_-]+$/.test(data.slug);
      const urlOk = typeof data.shareUrl === 'string'
        && data.shareUrl.startsWith('/s/') && data.shareUrl.length > 3;
      if (!slugOk && !urlOk) return null;
      return Object.assign({}, data, {
        slug: slugOk ? data.slug : data.shareUrl.slice(3),
        shareUrl: urlOk ? data.shareUrl : '/s/' + data.slug,
      });
    },

    async loadShares() {
      this.shareError = '';
      try {
        const res = await fetch('/api/admin/shares');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.shareError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareError = '加载失败，请重试';
          return;
        }
        this.shares = data.shares || [];
        // 存量旧码自动找回一次（服务端读带码短链跳转并校验
        // 哈希后写明文）；找回后刷新列表直接显示。
        if (!this._codeRecoverTried
            && this.shares.some((x) => x.codeRequired && !x.code)) {
          this._codeRecoverTried = true;
          this.recoverShareCodes(null, true);
        }
      } catch (e) {
        this.shareError = '加载失败，请重试';
      }
    },

    async recoverShareCodes(s, silent) {
      if (s) this.setShareCodeBusy(s, true);
      try {
        const res = await fetch('/api/admin/shares', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'recover_codes' }),
        });
        const data = await this.readJson(res);
        if (!res.ok) throw new Error('recover_failed');
        if (data.recovered > 0) {
          const list = await fetch('/api/admin/shares');
          const listData = await this.readJson(list);
          if (list.ok) this.shares = listData.shares || [];
        }
        if (!silent) {
          if (data.recovered > 0) {
            showPanToast('已找回 ' + data.recovered + ' 个提取码', 'success', '已显示在链接管理中');
          } else {
            showPanToast('没有可找回的提取码', 'warning', '无带码短链或短链未含码');
          }
        }
      } catch (e) {
        if (!silent) showPanToast('找回失败', 'error', '请稍后重试');
      } finally {
        if (s) this.setShareCodeBusy(s, false);
      }
    },

    async createShare() {
      this.shareError = '';
      this.shareOk = '';
      this.shareResult = null;
      if (!this.shareForm.prefix) {
        this.shareError = '请先选择文件夹';
        return;
      }
      this.shareBusy = true;
      try {
        const res = await fetch('/api/admin/shares', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prefix: this.shareForm.prefix,
            code: this.shareForm.noCode ? '' : this.shareForm.code,
            noCode: !!this.shareForm.noCode,
            expiresIn: this.shareForm.expiresIn,
          }),
        });
        const data = await this.readJson(res);
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          if (data.error === 'not_protected') this
          .shareError = '该文件夹当前不受保护，请先在受保护页勾选';
          else if (data.error === 'invalid_code') this
          .shareError = '提取码须为 4-12 位字母数字';
          else if (data.error === 'invalid_prefix') this.shareError = '文件夹前缀无效';
          else if (data.error === 'invalid_expires') this.shareError = '有效期无效';
          else this.shareError = '生成失败，请重试';
          return;
        }
        const result = this.normalizeShareResult(data);
        this.shareForm.code = '';
        await this.loadShares();
        this.shareResult = result;
        if (result) {
          this.shareOk = result && result.code ? '分享已生成，提取码在列表「链接管理」里随时可查看' : '分享已生成（无提取码）';
        } else {
          this.shareError = '分享已生成但链接返回异常，请在列表中查看';
        }
        this.syncSharesOverview();
        this.refreshOverview();
      } catch (e) {
        this.shareError = '生成失败，请重试';
      } finally {
        this.shareBusy = false;
      }
    },

    deleteShare(s) {
      this.openConfirmDialog({
        title: '撤销分享',
        body: '撤销「' + this.shareTitle(s)
          + '」后，该分享链接与提取码立即失效，访客将无法再访问。此操作无法恢复，确定撤销？',
        confirmText: '撤销分享',
        danger: true,
        onConfirm: async () => {
          this.shareError = ''; this.shareOk = ''; this.shareWarn = '';
          try {
            const res = await fetch(
              `/api/admin/shares/${encodeURIComponent(s.slug)}`,
              { method: 'DELETE' });
            if (res.status === 401) { this.goLogin('登录已失效，请重新登录'); return true; }
            if (!res.ok) { this.shareError = '撤销失败，请重试'; return false; }
            const data = await res.json().catch(() => ({}));
            this.shareOk = '已撤销';
            const queued = Array.isArray(data.sinkQueued) ? data.sinkQueued : [];
            if (queued.length) {
              const codes = queued.map((f) => f.shortCode).filter(Boolean);
              this.shareWarn = codes.length
                ? `以下短链已加入自动重试删除队列，无需手动处理：${codes.join('、')}`
                : '短链已加入自动重试删除队列，无需手动处理';
            }
            await this.loadShares(); this.syncSharesOverview(); this.refreshOverview();
            return true;
          } catch (e) { this.shareError = '撤销失败，请重试'; return false; }
        },
      });
    },

    shareCodeMetaText(s) {
      if (!s.codeRequired) return '无提取码';
      if (s.code) return '提取码 ' + s.code;
      return '提取码已设置';
    },

    toggleShareCodeVisible(s) {
      this.shareCodeHidden = Object.assign({}, this.shareCodeHidden,
        { [s.slug]: !this.shareCodeHidden[s.slug] });
    },

    startEditShareCode(s) {
      this.shareCodeError = Object.assign({}, this.shareCodeError,
        { [s.slug]: '' });
      this.shareCodeEditing = Object.assign({}, this.shareCodeEditing,
        { [s.slug]: s.code || '' });
      this.$nextTick(() => {
        const el = document.getElementById('share-code-input-' + s.slug);
        if (el) { el.focus(); el.select(); }
      });
    },

    cancelEditShareCode(s) {
      const next = Object.assign({}, this.shareCodeEditing);
      delete next[s.slug];
      this.shareCodeEditing = next;
    },

    setShareCodeBusy(s, busy) {
      this.shareCodeBusy = Object.assign({}, this.shareCodeBusy,
        { [s.slug]: busy });
    },

    // 改码/取消后服务端同步清理旧带码短链的结果文案。
    shareCodeSyncText(data) {
      const parts = [];
      if (data.shortlinksRemoved) {
        parts.push('旧带码短链已删除 ' + data.shortlinksRemoved + ' 条');
      }
      if (data.shortlinksQueued) {
        parts.push(data.shortlinksQueued + ' 条旧带码短链已加入自动删除队列');
      }
      if (data.unknownShortlinks > 0) {
        parts.push('另有 ' + data.unknownShortlinks
          + ' 条早期短链类型未知，请在短链列表核对');
      } else if (data.unknownShortlinks === -1) {
        parts.push('短链列表读取失败，请刷新核对旧带码短链');
      }
      return parts.join('；');
    },

    // 提取码变更统一入口：set_code（自定义）/ regenerate（随机）/
    // clear_code（取消）。成功后本地行立即更新、列表与短链刷新、
    // 概览同步；失败保留编辑输入并就地报错（不丢草稿）。
    async applyShareCodeAction(s, body, successText) {
      this.shareError = ''; this.shareWarn = '';
      this.setShareCodeBusy(s, true);
      try {
        const res = await fetch(
          `/api/admin/shares/${encodeURIComponent(s.slug)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return false;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          const msg = data.error === 'invalid_code'
            ? '提取码须为 4-12 位字母数字' : '操作失败，请重试';
          this.shareCodeError = Object.assign({}, this.shareCodeError,
            { [s.slug]: msg });
          showPanToast('提取码操作失败', 'error', msg);
          return false;
        }
        s.code = data.code || null;
        s.codeRequired = data.codeRequired !== false;
        this.cancelEditShareCode(s);
        const syncText = this.shareCodeSyncText(data);
        this.shareOk = successText + (syncText ? '。' + syncText : '');
        showPanToast(successText, 'success',
          syncText || '已生效');
        await this.loadShares();
        if (this.shareExpanded[s.slug]) await this.loadShareShortlinks(s);
        this.syncSharesOverview(); this.refreshOverview();
        return true;
      } catch (e) {
        this.shareCodeError = Object.assign({}, this.shareCodeError,
          { [s.slug]: '操作失败，请重试' });
        showPanToast('提取码操作失败', 'error', '请稍后重试');
        return false;
      } finally {
        this.setShareCodeBusy(s, false);
      }
    },

    async saveShareCode(s) {
      const draft = String(this.shareCodeEditing[s.slug] || '').trim();
      if (!/^[A-Za-z0-9]{4,12}$/.test(draft)) {
        this.shareCodeError = Object.assign({}, this.shareCodeError,
          { [s.slug]: '提取码须为 4-12 位字母数字' });
        return;
      }
      if (s.code && draft === s.code) {
        this.cancelEditShareCode(s);
        return;
      }
      await this.applyShareCodeAction(s,
        { action: 'set_code', code: draft }, '提取码已更新');
    },

    regenerateShare(s) {
      this.openConfirmDialog({
        title: '重新生成提取码',
        body: '重新生成后旧提取码、旧带码链接立即失效，旧带码短链会被自动删除（可再一键生成新的）。确定重新生成？',
        confirmText: '重新生成',
        danger: true,
        onConfirm: () => this.applyShareCodeAction(s,
          { action: 'regenerate' }, '新提取码已生成'),
      });
    },

    clearShareCode(s) {
      this.openConfirmDialog({
        title: '取消提取码',
        body: '取消后任何人打开分享链接即可访问，无需提取码；旧带码链接随即失效，旧带码短链会被自动删除。之后可随时重新设置，确定取消？',
        confirmText: '取消提取码',
        danger: true,
        onConfirm: () => this.applyShareCodeAction(s,
          { action: 'clear_code' }, '已取消提取码'),
      });
    },

    async copyShareCodeOnly(s) {
      if (!s.code) return;
      if (await this.copyWithToast(s.code, '提取码已复制', '粘贴即可发送')) {
        this.shareOk = '提取码已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制提取码');
        this.openManualCopy('提取码（请手动复制）：', s.code);
      }
    },

    async copyShareCodeLinkFor(s) {
      if (!s.code) return;
      const link = this.shareLinkOf(s)
        + '?code=' + encodeURIComponent(s.code);
      if (await this.copyWithToast(link, '带码链接已复制')) {
        this.shareOk = '带码链接已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('带码链接（请手动复制）：', link);
      }
    },

    // ---- 分享链接管理 ----
    // 状态判定（前端按行字段算）：已过期是终态，优先于已锁定。
    shareStatus(s) {
      const now = Math.floor(Date.now() / 1000);
      if (s.expiresAt && s.expiresAt <= now) return 'expired';
      if (s.lockedUntil && s.lockedUntil > now) return 'locked';
      if (!s.enabled) return 'disabled';
      return 'active';
    },

    shareStatusText(s) {
      const texts = {
        active: '正常',
        expired: '已过期',
        locked: '已锁定',
        disabled: '已停用',
      };
      return texts[this.shareStatus(s)] || '正常';
    },

    shareShortlinkTypeText(r) {
      if (r.targetKind === 'with_code') return '带码短链';
      if (r.targetKind === 'plain') return '普通短链';
      return '未知类型';
    },

    shortlinkTimeText(r) {
      if (!r.createdAt) return '';
      return this.formatTime(r.createdAt);
    },

    shareShortlinksRows(s) {
      return this.shareShortlinks[s.slug] || [];
    },

    async toggleShareDetail(s) {
      const on = !this.shareExpanded[s.slug];
      this.shareExpanded = Object.assign({}, this.shareExpanded,
        { [s.slug]: on });
      if (on && !this.shareShortlinks[s.slug] && this.shortenEnabled) {
        await this.loadShareShortlinks(s);
      }
    },

    async loadShareShortlinks(s) {
      this.shareShortlinksLoading = Object.assign(
        {}, this.shareShortlinksLoading, { [s.slug]: true });
      this.shareShortlinksError = Object.assign(
        {}, this.shareShortlinksError, { [s.slug]: '' });
      try {
        const res = await fetch(
          `/api/admin/shares/${encodeURIComponent(s.slug)}/shortlinks`);
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareShortlinksError = Object.assign(
            {}, this.shareShortlinksError, { [s.slug]: '短链加载失败，请重试' });
          return;
        }
        this.shareShortlinks = Object.assign({}, this.shareShortlinks,
          { [s.slug]: data.shortlinks || [] });
      } catch (e) {
        this.shareShortlinksError = Object.assign(
          {}, this.shareShortlinksError, { [s.slug]: '短链加载失败，请重试' });
      } finally {
        this.shareShortlinksLoading = Object.assign(
          {}, this.shareShortlinksLoading, { [s.slug]: false });
      }
    },

    setShareEnabled(s, enabled) {
      if (enabled) { this.doSetShareEnabled(s, true); return; }
      this.openConfirmDialog({
        title: '停用分享',
        body: '停用「' + this.shareTitle(s)
          + '」后，该分享链接与提取码立即失效，短链跳转后同样无法访问。之后可重新启用，确定停用？',
        confirmText: '停用', danger: true,
        onConfirm: () => this.doSetShareEnabled(s, false),
      });
    },

    async doSetShareEnabled(s, enabled) {
      this.shareError = ''; this.shareOk = '';
      try {
        const res = await fetch(
          `/api/admin/shares/${encodeURIComponent(s.slug)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: enabled ? 'enable' : 'disable' }),
          });
        if (res.status === 401) { this.goLogin('登录已失效，请重新登录'); return true; }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareError = enabled ? '启用失败，请重试' : '停用失败，请重试';
          return false;
        }
        s.enabled = data.enabled !== false;
        this.shareOk = enabled ? '已启用' : '已停用';
        this.syncSharesOverview(); this.refreshOverview();
        return true;
      } catch (e) {
        this.shareError = enabled ? '启用失败，请重试' : '停用失败，请重试';
        return false;
      }
    },

    async createPlainShortlink(s) {
      await this.copyShareShortLink(s);
      if (this.shareExpanded[s.slug]) await this.loadShareShortlinks(s);
    },

    async copyShortlinkRow(r) {
      if (!r.shortLink) return;
      if (await this.copyWithToast(r.shortLink, '短链已复制')) {
        this.shareOk = '短链已复制：' + r.shortLink;
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('短链地址（请手动复制）：', r.shortLink);
      }
    },

    deleteShortlinkRow(s, r) {
      this.openConfirmDialog({
        title: '删除短链',
        body: '删除后该短链立即失效，无法恢复；分享本身不受影响，确定删除？',
        confirmText: '删除短链', danger: true,
        onConfirm: async () => {
          this.shareError = ''; this.shareOk = ''; this.shareWarn = '';
          try {
            const res = await fetch(
              `/api/admin/shares/${encodeURIComponent(s.slug)}/shortlinks/${encodeURIComponent(r.shortCode)}`,
              { method: 'DELETE' });
            if (res.status === 401) { this.goLogin('登录已失效，请重新登录'); return true; }
            const data = await this.readJson(res);
            if (!res.ok) { this.shareError = '删除短链失败，请重试'; return false; }
            const queued = Array.isArray(data.sinkQueued) ? data.sinkQueued : [];
            if (queued.length) {
              this.shareWarn = '短链已加入自动重试删除队列，无需手动处理：'
                + queued.map((f) => f.shortCode).filter(Boolean).join('、');
            } else { this.shareOk = '短链已删除'; }
            await this.loadShareShortlinks(s); await this.loadShares();
            this.syncSharesOverview();
            return true;
          } catch (e) { this.shareError = '删除短链失败，请重试'; return false; }
        },
      });
    },

    purgeExpiredShares() {
      const now = Math.floor(Date.now() / 1000);
      const n = this.shares.filter((x) => x.expiresAt && x.expiresAt <= now).length;
      this.openConfirmDialog({
        title: '清理已过期分享',
        body: '将删除全部 ' + n + ' 条已过期分享及其已记录短链，此操作不可恢复，确定清理？',
        confirmText: '清理', danger: true,
        onConfirm: async () => {
          this.shareError = ''; this.shareOk = ''; this.shareWarn = '';
          try {
            const res = await fetch('/api/admin/shares', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'purge_expired' }),
            });
            if (res.status === 401) { this.goLogin('登录已失效，请重新登录'); return true; }
            const data = await this.readJson(res);
            if (!res.ok) { this.shareError = '清理失败，请重试'; return false; }
            this.shareOk = `已清理 ${data.purgedCount || 0} 条过期分享`;
            const queued = Array.isArray(data.sinkQueued) ? data.sinkQueued : [];
            if (queued.length) {
              const codes = queued.map((f) => f.shortCode).filter(Boolean);
              this.shareWarn = codes.length
                ? `以下短链已加入自动重试删除队列，无需手动处理：${codes.join('、')}`
                : '短链已加入自动重试删除队列，无需手动处理';
            }
            await this.loadShares(); this.syncSharesOverview(); this.refreshOverview();
            return true;
          } catch (e) { this.shareError = '清理失败，请重试'; return false; }
        },
      });
    },

    clearShareFilters() {
      this.shareFilterPrefix = 'all';
      this.shareFilterStatus = 'all';
      this.shareFilterOpen = false;
      this.openSelect = '';
    },

    shareFolderName(prefix) {
      const clean = String(prefix || '').replace(/\/+$/, '');
      return clean.split('/').pop() || clean || '根目录';
    },

    toggleShareFilterPanel() {
      this.openSelect = '';
      this.shareFilterOpen = !this.shareFilterOpen;
      if (this.shareFilterOpen) {
        this.shareFilterSearch = '';
        this.$nextTick(() => {
          if (this.$refs.shareFilterSearch) {
            this.$refs.shareFilterSearch.focus();
          }
        });
      }
    },

    pickShareFilter(prefix) {
      this.shareFilterPrefix = prefix;
      this.shareFilterOpen = false;
      this.$nextTick(() => {
        if (this.$refs.shareFilterBtn) this.$refs.shareFilterBtn.focus();
      });
    },

    toggleShareFilterNode(prefix) {
      this.shareFilterExpanded = {
        ...this.shareFilterExpanded,
        [prefix]: this.shareFilterExpanded[prefix] === false,
      };
    },

    onShareFilterBtnKeydown(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!this.shareFilterOpen) this.toggleShareFilterPanel();
      }
    },

    // 树内键盘：上下移动焦点、Esc 关闭并回焦筛选按钮。
    onShareTreeKeydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.shareFilterOpen = false;
        this.$nextTick(() => {
          if (this.$refs.shareFilterBtn) this.$refs.shareFilterBtn.focus();
        });
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const panel = e.target.closest('.share-tree-panel');
      if (!panel) return;
      const items = [...panel.querySelectorAll(
        'input, .share-tree-main')];
      const idx = items.indexOf(e.target);
      if (idx < 0) return;
      e.preventDefault();
      const next = e.key === 'ArrowDown'
        ? items[Math.min(idx + 1, items.length - 1)]
        : items[Math.max(idx - 1, 0)];
      if (next) next.focus();
    },

    selectLabel(options, value) {
      const hit = options.find((o) => o.value === value);
      return hit ? hit.label : value;
    },

    toggleSelect(name) {
      this.shareFilterOpen = false;
      this.openSelect = this.openSelect === name ? '' : name;
    },

    pickSelect(name, value) {
      if (name === 'expiry') this.shareForm.expiresIn = value;
      else if (name === 'status') this.shareFilterStatus = value;
      this.openSelect = '';
    },

    onSelectBtnKeydown(name, e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.openSelect !== name) this.openSelect = name;
        this.$nextTick(() => {
          const menu = e.target.closest('.admin-select')
            .querySelector('.admin-select-menu');
          const first = menu && (menu.querySelector('button.on')
            || menu.querySelector('button'));
          if (first) first.focus();
        });
      }
    },

    onSelectMenuKeydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        const wrap = e.target.closest('.admin-select');
        this.openSelect = '';
        this.$nextTick(() => {
          const btn = wrap && wrap.querySelector('.admin-select-btn');
          if (btn) btn.focus();
        });
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp'
        && e.key !== 'Home' && e.key !== 'End') return;
      const menu = e.target.closest('.admin-select-menu');
      if (!menu) return;
      const items = [...menu.querySelectorAll('button')];
      const idx = items.indexOf(e.target);
      e.preventDefault();
      let next = null;
      if (e.key === 'Home') next = items[0];
      else if (e.key === 'End') next = items[items.length - 1];
      else if (e.key === 'ArrowDown') {
        next = items[Math.min(idx + 1, items.length - 1)];
      } else next = items[Math.max(idx - 1, 0)];
      if (next) next.focus();
    },

    async copyShareLink(s) {
      if (await this.copyWithToast(this.shareLinkOf(s), '分享链接已复制')) {
        this.shareOk = '链接已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('链接地址（请手动复制）：', this.shareLinkOf(s));
      }
    },

    async copyShareShortLink(s) {
      if (!this.shortenEnabled) return;
      this.shareError = '';
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成短链…', '马上就好');
      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: '/s/' + s.slug }),
        });
        const data = await this.readJson(res);
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok || !data.shortLink) {
          gesture.cancel();
          this.shareError = data.error ? `复制短链失败：${data.error}` : '复制短链失败，请重试';
          toast.error('复制短链失败', '请稍后重试');
          return;
        }
        if (await gesture.complete(data.shortLink)) {
          this.shareOk = data.degraded
            ? (data.warning || '短链服务暂不可用，已复制长链')
              + '：' + data.shortLink
            : '短链已复制：' + data.shortLink;
          if (data.degraded) {
            toast.warning(data.warning || '短链服务暂不可用，已复制长链', '粘贴即可分享');
          } else {
            toast.success('短链已复制', '粘贴即可分享');
          }
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy(data.degraded
            ? '长链地址（短链服务暂不可用，请手动复制）：'
            : '短链地址（请手动复制）：', data.shortLink);
        }
        if (this.shareExpanded[s.slug]) await this.loadShareShortlinks(s);
      } catch (e) {
        gesture.cancel();
        this.shareError = '复制短链失败，请重试';
        toast.error('复制短链失败', '请稍后重试');
      }
    },

    async copyShareResult() {
      if (!this.shareResult || !this.shareResultLink || !this.shareResult.code) {
        this.shareError = '分享链接返回异常，无法复制';
        return;
      }
      const text = `链接：${this.shareResultLink}\n提取码：${this.shareResult.code}`;
      if (await this.copyWithToast(text, '链接与提取码已复制')) {
        this.shareOk = '链接与提取码已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的内容');
        this.openManualCopy('链接与提取码（请手动复制）：', text);
      }
    },

    // 带提取码的链接：origin + /s/<slug> + ?code=<code>，访客打开即自动验码。
    // 结果框与链接管理共用（提取码在后台可见可编辑）。
    async copyShareCodeLink() {
      if (!this.shareResult || !this.shareResultLink || !this.shareResult.code) {
        this.shareError = '分享链接返回异常，无法复制';
        return;
      }
      const link = this
      .shareResultLink + '?code=' + encodeURIComponent(this.shareResult.code);
      if (await this.copyWithToast(link, '带提取码的链接已复制')) {
        this.shareOk = '带提取码的链接已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('带提取码的链接（请手动复制）：', link);
      }
    },

    async copyShareCodeShortLinkFor(s) {
      if (!s.code) return;
      await this.copyShareCodeShortLink({ slug: s.slug, code: s.code });
      if (this.shareExpanded[s.slug]) await this.loadShareShortlinks(s);
      await this.loadShares();
    },

    // 带提取码的短链：把带码链接交给 /api/shorten，短链跳转后访客仍落
    // 在带码链接上、自动验码一次。结果框与链接管理共用。
    async copyShareCodeShortLink(target) {
      // Only an explicit { slug, code } object counts as a target:
      // a bare @click binding would pass the MouseEvent here, whose
      // slug/code are undefined (2026-12-27: result-box button always
      // reported 分享链接返回异常 despite a valid share).
      const explicit = target && typeof target.slug === 'string'
        && typeof target.code === 'string' ? target : null;
      const slug = explicit ? explicit.slug
        : (this.shareResult && this.shareResult.slug);
      const code = explicit ? explicit.code
        : (this.shareResult && this.shareResult.code);
      if (!slug || !code) {
        this.shareError = '分享链接返回异常，无法复制';
        return;
      }
      this.shareError = '';
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成短链…', '马上就好');
      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: '/s/' + slug + '?code=' + encodeURIComponent(code),
          }),
        });
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok || !data.shortLink) {
          gesture.cancel();
          this.shareError = data.error ? `复制失败：${data.error}` : '复制失败，请重试';
          toast.error('复制失败', '请稍后重试');
          return;
        }
        if (await gesture.complete(data.shortLink)) {
          this.shareOk = data.degraded
            ? (data.warning || '短链服务暂不可用，已复制长链')
              + '：' + data.shortLink
            : '带提取码的短链已复制：' + data.shortLink;
          if (data.degraded) {
            toast.warning(data.warning || '短链服务暂不可用，已复制长链', '粘贴即可分享');
          } else {
            toast.success('带提取码的短链已复制', '粘贴即可分享');
          }
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy(data.degraded
            ? '长链地址（短链服务暂不可用，请手动复制）：'
            : '带提取码的短链（请手动复制）：', data.shortLink);
        }
      } catch (e) {
        gesture.cancel();
        this.shareError = '复制失败，请重试';
        toast.error('复制失败', '请稍后重试');
      }
    },

    // ---- 账号 ----
    async loadAccounts() {
      this.acctError = '';
      this.acctOk = '';
      try {
        const res = await fetch('/api/admin/accounts');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.acctError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.acctError = '加载失败，请重试';
          return;
        }
        this.users = (data.users || []).map((u) => ({
          user: u.user,
          role: u.role || 'user',
          enabled: u.enabled !== false,
          davEnabled: !!u.davEnabled,
          _newPass: '',
        }));
      } catch (e) {
        this.acctError = '加载失败，请重试';
      }
    },

    async createUser() {
      this.acctError = '';
      this.acctOk = '';
      if (!this.newAcct.user || !this.newAcct.password) {
        this.acctError = '请填写账号和密码';
        return;
      }
      try {
        const res = await fetch('/api/admin/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user: this.newAcct.user,
            password: this.newAcct.password,
            role: this.newAcct.role,
            davEnabled: !!this.newAcct.davEnabled,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.acctError = data.error ? `新建失败：${data.error}` : '新建失败，请重试';
          return;
        }
        this.newAcct = { user: '',
        password: '',
        role: 'user',
        davEnabled: false };
        await this.loadAccounts();
        this.syncAccountsOverview(); this.refreshOverview();
        if (!this.acctError) this.acctOk = '账号已创建';
      } catch (e) {
        this.acctError = '新建失败，请重试';
      }
    },

    async saveUser(u) {
      this.acctError = '';
      this.acctOk = '';
      const body = { role: u.role,
      enabled: !!u.enabled,
      davEnabled: !!u.davEnabled };
      if (u._newPass) body.password = u._newPass;
      try {
        const res = await fetch('/api/admin/accounts/'
          + encodeURIComponent(u.user),
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.acctError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        u._newPass = '';
        this.acctOk = '已保存';
        this.syncAccountsOverview(); this.refreshOverview();
      } catch (e) {
        this.acctError = '保存失败，请重试';
      }
    },

    // 修改当前登录账号的口令。账号已在库里时直接 PUT 改密；部署口令
    // 账号（不在库里）首次设置时在库里为其建 admin 行，此后该账号的
    // 登录口令以库里为准（账号库行存在时优先于部署口令，见 read-auth）。
    // 列表过期导致首选路径走错时，按 404/409 各重试一次另一路径。
    async changeMyPassword() {
      this.acctError = '';
      this.acctOk = '';
      if (!this.user) {
        this.acctError = '请先登录';
        return;
      }
      if (!this.myNewPass || this.myNewPass.length > 256) {
        this.acctError = '请填写新密码（不超过 256 字符）';
        return;
      }
      if (this.myNewPass !== this.myNewPass2) {
        this.acctError = '两次输入的新密码不一致';
        return;
      }
      const base = '/api/admin/accounts';
      const attempt = (method, body) => fetch(
        method === 'POST'
          ? base
          : base + '/' + encodeURIComponent(this.user),
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      const putBody = { password: this.myNewPass };
      const postBody = {
        user: this.user,
        password: this.myNewPass,
        role: 'admin',
        davEnabled: false,
      };
      try {
        const inLibrary = this.users.some((u) => u.user === this.user);
        let res = inLibrary
          ? await attempt('PUT', putBody)
          : await attempt('POST', postBody);
        let data = await this.readJson(res);
        if (!res.ok
          && ((res.status === 404 && inLibrary)
            || (res.status === 409 && !inLibrary))) {
          res = inLibrary
            ? await attempt('POST', postBody)
            : await attempt('PUT', putBody);
          data = await this.readJson(res);
        }
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          this.acctError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.myNewPass = '';
        this.myNewPass2 = '';
        // loadAccounts 会先清掉 acctOk，故成功文案必须在它完成后再写，
        // 否则刚显示就被清掉（删账号旧代码同病，已一并改顺）。
        await this.loadAccounts();
        this.syncAccountsOverview(); this.refreshOverview();
        if (!this.acctError) {
          this.acctOk = inLibrary
            ? '我的密码已修改，下次登录请用新密码'
            : '我的密码已修改（已在账号库中建立该账号，此后登录口令以库里为准），下次登录请用新密码';
        }
      } catch (e) {
        this.acctError = '保存失败，请重试';
      }
    },

    deleteUser(username) {
      this.openConfirmDialog({
        title: '删除账号',
        body: '确定删除账号「' + username
          + '」吗？删除后该账号将无法登录，其权限规则也将失效。此操作无法恢复。',
        confirmText: '删除账号', danger: true,
        onConfirm: async () => {
          this.acctError = ''; this.acctOk = '';
          try {
            const res = await fetch('/api/admin/accounts/'
              + encodeURIComponent(username), { method: 'DELETE' });
            if (res.status === 401) { this.goLogin('登录已失效，请重新登录'); return true; }
            if (!res.ok) {
              const data = await this.readJson(res);
              this.acctError = data.error ? `删除失败：${data.error}` : '删除失败，请重试';
              return false;
            }
            await this.loadAccounts();
            this.syncAccountsOverview(); this.refreshOverview();
            if (!this.acctError) this.acctOk = '账号已删除';
            return true;
          } catch (e) { this.acctError = '删除失败，请重试'; return false; }
        },
      });
    },

    // ---- 权限 ----
    async loadPermissions() {
      this.permError = '';
      this.permLoading = true;
      try {
        const res = await fetch('/api/admin/permissions');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.permError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.permError = '加载失败，请重试';
          return;
        }
        this.rules = data.rules || [];
        this.permUsers = data.users || [];
        this.permProtected = data.protected || [];
        this.permAudit = data.audit || [];
      } catch (e) {
        this.permError = '加载失败，请重试';
      } finally {
        this.permLoading = false;
      }
    },

    permExistingAccess(prefix) {
      if (!this.newRule.user) return '';
      const r = this.rules.find(
        (x) => x.user === this.newRule.user && x.prefix === prefix);
      return r ? r.access : '';
    },

    pickerRowClick(row) {
      if (this.pickerTarget === 'rule') {
        this.togglePickerMulti(row.prefix);
      } else {
        this.pickerSelected = row.prefix;
      }
    },

    togglePickerMulti(prefix) {
      if (this.permExistingAccess(prefix)) return;
      const i = this.pickerMulti.indexOf(prefix);
      if (i >= 0) this.pickerMulti.splice(i, 1);
      else this.pickerMulti.push(prefix);
    },

    removeNewRuleFolder(prefix) {
      this.newRule.prefixes = this.newRule.prefixes.filter((f) => f !== prefix);
    },

    jumpToFolder(prefix) {
      this.tab = 'files';
      this.cwd = prefix;
      this.fileSearch = '';
      this.fetchFilesAdmin();
      this.$nextTick(() => this.scrollNavToCurrent());
    },

    showPermUndo(text, undoFn) {
      this.dismissPermUndo();
      const timer = setTimeout(() => { this.permUndo = null; }, 10000);
      this.permUndo = { text, undoFn, timer };
    },

    dismissPermUndo() {
      if (this.permUndo) clearTimeout(this.permUndo.timer);
      this.permUndo = null;
    },

    async runPermUndo() {
      const undo = this.permUndo;
      this.dismissPermUndo();
      if (undo) await undo.undoFn();
    },

    async postRule(user, prefix, access) {
      const res = await fetch('/api/admin/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, prefix, access }),
      });
      if (res.status === 401) {
        this.goLogin('登录已失效，请重新登录');
        return false;
      }
      return res.ok;
    },

    // 点徽章切换只读/可写：立即生效，失败回滚，10 秒内可撤销。
    async toggleRuleAccess(r) {
      if (r.access === 'none') return;
      const key = r.user + '|' + r.prefix;
      if (this.permBusy === key) return;
      const before = r.access;
      const next = before === 'write' ? 'read' : 'write';
      this.permBusy = key;
      this.permError = '';
      this.permOk = '';
      r.access = next;
      try {
        if (!(await this.postRule(r.user, r.prefix, next))) {
          r.access = before;
          this.permError = '切换失败，已恢复为' + this.accessText(before);
          return;
        }
        this.showPermUndo(
          '「' + r.user + '」对 ' + r.prefix + ' 已改为' + this.accessText(next),
          async () => {
            if (await this.postRule(r.user, r.prefix, before)) {
              r.access = before;
              this.loadPermissions();
            } else {
              this.permError = '撤销失败，请手动切换回来';
            }
          });
        this.loadPermissions();
      } catch (e) {
        r.access = before;
        this.permError = '切换失败，已恢复为' + this.accessText(before);
      } finally {
        this.permBusy = '';
      }
    },

    // 批量新增：多选文件夹一次提交，逐项结果明示（新增/跳过/无效）。
    async createRules() {
      this.permError = '';
      this.permOk = '';
      this.permBatchResults = [];
      if (!this.newRule.user || !this.newRule.prefixes.length) {
        this.permError = '请选择账号和文件夹';
        return;
      }
      this.permCreating = true;
      try {
        const res = await fetch('/api/admin/permissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user: this.newRule.user,
            prefixes: this.newRule.prefixes,
            access: this.newRule.access,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.permError = data.error ? `新增失败：${data.error}` : '新增失败，请重试';
          return;
        }
        this.permBatchResults = data.results || [];
        const added = this.permBatchResults.filter((r) => r.status === 'added').length;
        const skipped = this.permBatchResults.length - added;
        this.permOk = '已新增 ' + added + ' 条规则'
          + (skipped ? '，跳过 ' + skipped + ' 项（见下方明细）' : '');
        const addedPrefixes = new Set(
          this.permBatchResults.filter((r) => r.status === 'added').map((r) => r.prefix));
        this.newRule.prefixes = this.newRule.prefixes.filter((f) => !addedPrefixes.has(f));
        await this.loadPermissions();
      } catch (e) {
        this.permError = '新增失败，请重试';
      } finally {
        this.permCreating = false;
      }
    },

    deleteRule(r) {
      this.openConfirmDialog({
        title: '删除权限规则',
        body: '确定删除「' + r.user + ' — ' + r.prefix
          + '」的权限规则吗？删除后该账号对该文件夹的访问将按默认规则判定。',
        confirmText: '删除', danger: true,
        onConfirm: async () => {
          try {
            const res = await fetch('/api/admin/permissions', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ user: r.user, prefix: r.prefix }),
            });
            if (res.status === 401) { this.goLogin('登录已失效，请重新登录'); return true; }
            if (!res.ok) {
              const data = await this.readJson(res);
              this.permError = data.error ? `删除失败：${data.error}` : '删除失败，请重试';
              return false;
            }
            this.permOk = '';
            this.showPermUndo(
              '已删除「' + r.user + '」对 ' + r.prefix + ' 的' + this.accessText(r.access) + '规则',
              async () => {
                if (await this.postRule(r.user, r.prefix, r.access)) {
                  this.loadPermissions();
                } else {
                  this.permError = '撤销失败，请手动重新新增';
                }
              });
            await this.loadPermissions();
            return true;
          } catch (e) { this.permError = '删除失败，请重试'; return false; }
        },
      });
    },

    // 账号视角预览：服务端按真实判定算可见目录树，只读不切会话。
    async openPermPreview(user) {
      this.permPreview = { user, tree: [], isAdmin: false, enabled: true, truncated: false };
      this.permPreviewLoading = true;
      this.permPreviewError = '';
      this.permPreviewExpanded = {};
      try {
        const res = await fetch('/api/admin/permissions?preview=' + encodeURIComponent(user));
        if (res.status === 401) {
          this.closePermPreview();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.permPreviewError = '预览加载失败，请重试';
          return;
        }
        this.permPreview = data;
        const expanded = {};
        for (const n of data.tree || []) expanded[n.prefix] = true;
        this.permPreviewExpanded = expanded;
      } catch (e) {
        this.permPreviewError = '预览加载失败，请重试';
      } finally {
        this.permPreviewLoading = false;
      }
    },

    closePermPreview() {
      this.permPreview = null;
      this.permPreviewError = '';
    },

    togglePermPreviewNode(prefix) {
      this.permPreviewExpanded[prefix] = !this.permPreviewExpanded[prefix];
    },

    permPreviewAccessText(access) {
      return {
        admin: '管理员',
        write: '可写',
        read: '只读',
        public: '公开',
        traverse: '仅路过',
      }[access] || access;
    },

    isPermCollapsed(g) {
      if (this.permSearch.trim()) return false;
      if (Object.prototype.hasOwnProperty.call(this.permCollapsed, g.user)) {
        return !!this.permCollapsed[g.user];
      }
      return g.role === 'admin';
    },

    togglePermCollapsed(g) {
      this.permCollapsed = {
        ...this.permCollapsed,
        [g.user]: !this.isPermCollapsed(g),
      };
      try {
        localStorage.setItem('flarepan-perm-collapsed',
          JSON.stringify(this.permCollapsed));
      } catch (e) { /* 隐私模式下不持久化 */ }
    },

    formatAuditTime(t) {
      if (!t) return '—';
      const d = new Date(t);
      if (isNaN(d.getTime())) return '—';
      try {
        const parts = new Intl.DateTimeFormat('zh-CN', {
          timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit',
          day: '2-digit', hour: '2-digit', minute: '2-digit',
          hour12: false,
        }).formatToParts(d);
        const m = {};
        for (const part of parts) m[part.type] = part.value;
        return m.year + '-' + m.month + '-' + m.day + ' '
          + m.hour + ':' + m.minute;
      } catch (e) {
        return this.formatDate(t);
      }
    },

    pickerSelectAllVisible() {
      const add = this.pickerVisibleRows
        .filter((r) => r.kind === 'folder' && !this.permExistingAccess(r.prefix))
        .map((r) => r.prefix)
        .filter((f) => !this.pickerMulti.includes(f));
      this.pickerMulti = [...this.pickerMulti, ...add];
    },

    permAuditActionText(a) {
      return { add: '新增了', change: '修改了', delete: '删除了' }[a.action] || a.action;
    },

    permAuditDetailText(a) {
      if (!a.detail) return '';
      if (a.detail.includes('->')) {
        const parts = a.detail.split('->');
        return '（' + this.accessText(parts[0]) + ' → ' + this.accessText(parts[1]) + '）';
      }
      return '（' + this.accessText(a.detail) + '）';
    },
  },

  created() {
    if (new URL(window.location).searchParams.get('prism_error') === '1') {
      this.loginError = '统一登录未完成，请重试或用账号密码登录';
    }
    try {
      const saved = JSON.parse(
        localStorage.getItem('flarepan-perm-collapsed') || '{}');
      if (saved && typeof saved === 'object') this.permCollapsed = saved;
    } catch (e) { /* 忽略损坏的本地状态 */ }
    this.checkStatus();
    this.$nextTick(() => {
      const el = this.$refs.loginUserInput;
      if (el && this.view === 'login') el.focus();
      this.onNavScroll();
    });
    this._onAdminKeydown = (e) => {
      if (e.key !== 'Escape') return;
      if (this.shareFilterOpen || this.openSelect) {
        this.shareFilterOpen = false; this.openSelect = '';
      } else if (this.confirmDialog) this.closeConfirmDialog();
      else if (this.renameDialog) this.closeRenameDialog();
      else if (this.shareMenuSlug) this.shareMenuSlug = null;
      else if (this.pickerOpen) this.closePicker();
      else if (this.deleteConfirm) this.closeDeleteConfirm();
    };
    window.addEventListener('keydown', this._onAdminKeydown);
    // 短链总开关（公开配置；取不到时默认开启，与旧行为一致）。
    // 复用 App 壳已拉的 site-config promise，全站只拉一次
    // （2026-12-22 性能批次 A）；独立打开时兜底自拉。
    (window.__panSiteConfig
      || fetch('/api/site-config').then((res) => res.json()))
      .then((data) => {
        if (data && typeof data.shortlink_enabled === 'boolean') {
          this.shortenEnabled = data.shortlink_enabled;
        }
        if (data && (data.skin === 'starship'
            || data.skin === 'original')) {
          this.skinLocal = data.skin;
          this.applySkin(data.skin);
        }
      })
      .catch(() => {});
    // 跨页签联动：另一页换肤写 localStorage 后，本页收到 storage 事件
    // 即时跟换，不刷新。
    this._onSkinStorage = (e) => {
      if (e.key === 'pan-skin' && (e.newValue === 'starship'
          || e.newValue === 'original')) {
        this.skinLocal = e.newValue;
        this.applySkin(e.newValue);
      }
    };
    window.addEventListener('storage', this._onSkinStorage);
  },
};
</script>

<style>
/* 管理后台样式：与公开站同一套设计语言 ——
   字体 ZhuZiAWan、主色 teal rgb(57,144,155)、半透明白面板 + 模糊、
   圆角 10/12/16、主按钮 50px pill + 阴影、whitesmoke 次级面。
   公开站实际呈现为浅色，后台同样用浅色，不另起深色主题。 */
.admin-page {
  min-height: 100%;
  padding: 24px 16px 60px;
  font-family: "ZhuZiAWan", -apple-system, BlinkMacSystemFont, "Segoe UI Adjusted",
    "Segoe UI", "Liberation Sans", sans-serif;
  background-image: url("/assets/bg-light-1600.webp?v=__PAN_VERSION__");
  background-size: cover;
  background-position: center;
  color: #2c2c2c;
}
/* 手机档背景换 900px 版（与预加载同 URL，不重复下载 1600 档）；
   __PAN_VERSION__ 由 tools/build-frontend.mjs 构建时替换为当前
   版本，bump 不漏改（原硬编码旧版本号致后台重复下载 117 KB）。 */
@media (max-width: 768px) {
  .admin-page {
    background-image: url("/assets/bg-light-900.webp?v=__PAN_VERSION__");
  }
}
/* 表单控件默认不继承字体（浏览器 UA 样式会盖掉），这里显式继承，
   否则管理后台所有输入框/下拉框都会是系统字体、与前端正文两样。
   这是上一轮“字体已一致”判断的漏点：正文有 main.css 的直接规则，
   但 input/select 不在 main.css 的字体规则里。 */
.admin-page input,
.admin-page select,
.admin-page textarea,
.admin-page button {
  font-family: inherit;
}
.admin-page button {
  font-size: 15px;
  padding: 8px 14px;
  border: none;
  border-radius: 10px;
  background: rgb(245, 245, 245);
  transition: background-color 0.2s ease-in-out;
}
.admin-page button:hover:not(:disabled) {
  background: rgb(212, 212, 212);
}
.admin-page button:disabled {
  opacity: 0.55;
  cursor: default;
}
.admin-page input[type="text"],
.admin-page input[type="password"],
.admin-page input[type="number"],
.admin-page input:not([type]) {
  background-color: whitesmoke;
  border: none;
  border-radius: 16px;
  padding: 10px 14px;
  box-sizing: border-box;
  font-size: 15px;
}
/* 上传限制卡片：数字输入框与其它输入框同款圆角底，单位后缀与提示
   分行排布，不再是裸 label + 裸 number 输入框。 */
.admin-limit-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 12px 0;
}
.admin-limit-card {
  background: rgba(255, 255, 255, 0.65);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
  padding: 16px;
}
.admin-limit-label {
  font-size: 15px;
  margin-bottom: 8px;
}
.admin-limit-field {
  display: flex;
  align-items: center;
  gap: 8px;
}
.admin-limit-field input {
  flex: 1;
  min-width: 0;
}
/* 数字输入框去掉浏览器默认上下箭头，改走键盘输入，与其它输入框一样干净 */
.admin-limit-field input::-webkit-outer-spin-button,
.admin-limit-field input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.admin-limit-field input[type="number"] {
  -moz-appearance: textfield;
  appearance: textfield;
}
.admin-limit-unit {
  font-size: 14px;
  color: dimgray;
  flex-shrink: 0;
}
.admin-limit-hint {
  font-size: 13px;
  color: dimgray;
  margin-top: 6px;
}
.admin-page select {
  appearance: none; -webkit-appearance: none;
  background-color: rgba(255, 255, 255, 0.82);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23256b73' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 16px;
  border: 1px solid rgba(22, 48, 58, 0.16);
  border-radius: 14px;
  padding: 10px 36px 10px 13px;
  font-size: 15px;
  color: #16303a;
  box-shadow: 0 6px 18px -12px rgba(28, 78, 88, 0.35);
}
.admin-page select option { background: #f4f8f8; color: #16303a; }
.admin-page code {
  background-color: whitesmoke;
  padding: 2px 8px;
  border-radius: 8px;
}
.admin-login {
  max-width: 420px;
  margin: 80px auto 0;
  background: rgba(255, 255, 255, 0.65);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
  padding: 28px 24px;
}
.admin-home-link {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  gap: 8px;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
}
.admin-home-link img { height: 24px; width: 24px; }
.admin-home-link:hover { opacity: 0.85; }
.admin-home-link:focus-visible {
  outline: 2px solid rgb(57, 144, 155);
  outline-offset: 3px;
  border-radius: 6px;
}
.admin-login h1,
.admin-bar h1 {
  font-size: 20px;
  margin: 0;
}
.admin-sub {
  color: dimgray;
  font-size: 14px;
  line-height: 1.6;
}
.admin-form label {
  display: block;
  margin-bottom: 12px;
  font-size: 14px;
}
.admin-form input {
  display: block;
  width: 100%;
  margin-top: 4px;
}
.admin-form .admin-btn-primary {
  width: 100%;
  margin-top: 4px;
}
.admin-prism-link {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-top: 10px;
  padding: 9px 18px;
  font-size: 14px;
  text-align: center;
  text-decoration: none;
  border-radius: 50px;
  border: 1.5px solid rgba(57, 144, 155, 0.4);
  background: rgba(255, 255, 255, 0.75);
  color: #256b73;
  cursor: pointer;
}
.admin-page .admin-btn-primary {
  padding: 10px 24px;
  background: rgb(57, 144, 155);
  color: #fff;
  border: 0;
  border-radius: 50px;
  cursor: pointer;
  box-shadow: 2px 4px 6px rgba(0, 0, 0, 0.3);
  font-size: 15px;
}
.admin-page .admin-btn-primary:hover:not(:disabled) {
  background: rgb(45, 115, 124);
}
.admin-page .admin-btn-primary:disabled {
  box-shadow: none;
}
.admin-page .admin-btn {
  padding: 8px 16px;
  cursor: pointer;
  background: rgb(245, 245, 245);
  border-radius: 10px;
}
.admin-console {
  max-width: 1100px;
  margin: 0 auto;
  background: rgba(255, 255, 255, 0.65);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
  padding: 24px;
}
.admin-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
.admin-who {
  margin-left: auto;
  background: whitesmoke;
  border-radius: 50px;
  padding: 6px 14px;
  font-size: 13px;
  color: dimgray;
}
/* 侧栏布局：左导航 + 右内容。 */
.admin-layout {
  display: flex;
  gap: 24px;
  margin-top: 16px;
  align-items: flex-start;
}
.admin-sidebar {
  flex: 0 0 200px;
  position: sticky;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.admin-nav-group {
  margin-top: 14px;
}
.admin-nav-group-title {
  font-size: 12px;
  color: #5f6b72;
  letter-spacing: 0.08em;
  padding: 0 12px 6px;
}
.admin-page .admin-nav-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 9px 12px;
  border-radius: 10px;
  background: transparent;
  color: #24292f;
  font-size: 14px;
}
.admin-page .admin-nav-item:hover:not(.on) {
  background: rgba(0, 0, 0, 0.05);
}
.admin-page .admin-nav-item.on {
  background: rgb(57, 144, 155);
  color: #fff;
  font-weight: bold;
  box-shadow: 2px 4px 6px rgba(0, 0, 0, 0.3);
}
.admin-nav-label {
  flex: 1;
  min-width: 0;
}
.admin-nav-badge {
  flex: none;
  min-width: 20px;
  text-align: center;
  font-size: 12px;
  line-height: 1.6;
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  color: #57606a;
}
.admin-nav-item.on .admin-nav-badge {
  background: rgba(255, 255, 255, 0.25);
  color: #fff;
}
/* 侧栏底部状态行：绿点自身闪烁（只有小点本身的透明度明暗，无扩散环）。 */
.admin-nav-status {
  margin-top: 18px;
  padding: 12px 12px 4px;
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  font-size: 13px;
  color: #656d76;
  display: flex;
  align-items: center;
  gap: 8px;
}
.admin-status-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #8b949e;
}
.admin-status-dot.ok {
  background: #3fb950;
  animation: admin-dot-blink 1.6s ease-in-out infinite;
}
.admin-status-dot.bad {
  background: #f85149;
}
@keyframes admin-dot-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
.admin-main {
  flex: 1;
  min-width: 0;
}
.admin-console, .admin-layout, .admin-main section {
  min-width: 0;
  box-sizing: border-box;
}

/* 概览页：四个数 + 一句话 + 最近动态 + 常用按钮。 */
.admin-ov-grid {
  display: grid;
  /* minmax(0,1fr)：长文件名副文的 min-content 不许把列撑爆
     （2026-12-18 账号卡被挤出面板案）。 */
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
}
.admin-ov-card {
  min-width: 0;
  background: rgba(255, 255, 255, 0.75);
  border: 1px solid rgba(57, 144, 155, 0.14);
  border-radius: 14px;
  padding: 14px 16px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}
/* 概览骨架屏：四卡+动态占位，微光扫过（reduced-motion 静止）。 */
.admin-skel {
  border-radius: 8px;
  background: linear-gradient(100deg, rgba(57,144,155,0.10) 40%,
    rgba(57,144,155,0.22) 50%, rgba(57,144,155,0.10) 60%);
  background-size: 200% 100%;
  animation: admin-skel-shimmer 1.4s ease-in-out infinite;
}
@keyframes admin-skel-shimmer {
  from { background-position: 120% 0; }
  to { background-position: -80% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .admin-skel { animation: none; }
}
.admin-skel-num { width: 55%; height: 28px; }
.admin-skel-label { width: 38%; height: 14px; margin-top: 8px; }
.admin-skel-sub { width: 82%; height: 12px; margin-top: 14px; }
.admin-skel-line { height: 16px; margin: 14px 0; }
.admin-skel-line.short { width: 62%; }
.admin-ov-num {
  font-size: 24px;
  font-weight: bold;
  line-height: 1.2;
}
.admin-ov-label {
  font-size: 13px;
  color: #656d76;
  margin-top: 2px;
}
.admin-ov-sub {
  font-size: 12px;
  color: #4d5a61;
  margin-top: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.admin-ov-bar {
  height: 6px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  margin-top: 10px;
  overflow: hidden;
}
.admin-ov-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: rgb(57, 144, 155);
}
/* 不限量时进度条常显：斜纹填充表示“无上限”，与百分比实心填充区分。 */
.admin-ov-bar-fill.is-unlimited {
  width: 100%;
  background: repeating-linear-gradient(45deg, rgba(57, 144, 155, 0.28) 0 6px, rgba(57, 144, 155, 0.08) 6px 12px);
}
.admin-ov-sentence {
  font-size: 14px;
  color: #24292f;
  margin: 4px 0 20px;
}
.admin-ov-h3 {
  font-size: 15px;
  margin: 0 0 8px;
}
.admin-ov-activity {
  list-style: none;
  margin: 0 0 20px;
  padding: 0;
}
.admin-ov-activity li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 2px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
  font-size: 14px;
}
.admin-ov-act-kind {
  flex: none;
  font-size: 12px;
  color: #656d76;
  background: rgba(0, 0, 0, 0.05);
  border-radius: 999px;
  padding: 2px 8px;
}
.admin-ov-act-main {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.admin-ov-act-time {
  flex: none;
  font-size: 12px;
  color: #5f6b72;
}
.admin-ov-act-empty {
  color: #5f6b72;
}
.admin-ov-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

@media (max-width: 900px) and (min-width: 601px) {
  .admin-ov-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

/* 挂载页表单：标签定宽，输入框自适应。 */
.admin-field-label {
  min-width: 100px;
  font-size: 14px;
  color: #333;
}
/* 作用域只读显示：等宽字、允许长 URL 换行，不可编辑。 */
.admin-scope {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: #57606a;
  word-break: break-all;
  flex: 1;
  min-width: 0;
}
.admin-coming {
  font-size: 12px;
  font-weight: normal;
  color: #5f6b72;
  background: rgba(0, 0, 0, 0.05);
  border-radius: 999px;
  padding: 2px 8px;
  vertical-align: middle;
}
.admin-console section h2 {
  font-size: 18px;
  margin: 0 0 4px;
}
.admin-console section > p,
.admin-desc {
  color: dimgray;
  font-size: 14px;
  line-height: 1.6;
}
.admin-error {
  color: #c00;
  background: rgba(204, 0, 0, 0.07);
  border-radius: 10px;
  padding: 10px 14px;
  margin: 12px 0;
}
.admin-toast {
  position: fixed;
  /* 与共享 toast 同规则：桌面顶部居中（顶栏下方）、手机底部居中。 */
  top: 92px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 200;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(640px, calc(100vw - 32px));
  padding: 12px 16px;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  font-size: 15px;
  box-sizing: border-box;
}
@media (max-width: 767px) {
  .admin-toast {
    top: auto;
    bottom: calc(26px + env(safe-area-inset-bottom, 0px));
  }
}
.admin-toast-error {
  color: #c00;
  background: rgba(255, 235, 235, 0.97);
  border: 1px solid rgba(204, 0, 0, 0.3);
}
.admin-toast-ok {
  color: #1a7a1a;
  background: rgba(235, 255, 235, 0.97);
  border: 1px solid rgba(26, 122, 26, 0.3);
}
.admin-toast .admin-toast-close {
  flex: 0 0 auto;
  background: transparent;
  border: none;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  color: inherit;
  padding: 0 2px;
}
.admin-ok {
  color: #1a7a1a;
  background: rgba(26, 122, 26, 0.08);
  border-radius: 10px;
  padding: 10px 14px;
  margin: 12px 0;
}
.admin-warn {
  color: #7a5a00;
  background: rgba(255, 193, 7, 0.15);
  border-radius: 10px;
  padding: 10px 14px;
  margin: 12px 0;
}
.admin-busy {
  color: dimgray;
  font-size: 14px;
}
/* 短链总开关：拨动式开关，与后台青色主色一致；原生复选框只保留给读屏。 */
.switch-row {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}
.switch-label {
  font-weight: 600;
}
.switch {
  position: relative;
  display: inline-block;
}
.switch input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.switch-track {
  display: inline-block;
  width: 48px;
  height: 28px;
  border-radius: 14px;
  background: #c8c8c8;
  position: relative;
  transition: background 0.2s;
  vertical-align: middle;
}
.switch-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: left 0.2s;
}
.switch input:checked + .switch-track {
  background: rgb(57, 144, 155);
}
.switch input:checked + .switch-track .switch-thumb {
  left: 23px;
}
.switch input:disabled + .switch-track {
  opacity: 0.5;
}
.switch-hint {
  color: #666;
  font-size: 14px;
}

.admin-row {
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 10px 0;
  flex-wrap: wrap;
}
.admin-page .admin-row input:not([type="checkbox"]) {
  flex: 1;
  min-width: 160px;
}
.admin-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.admin-list li {
  display: flex;
  gap: 10px;
  align-items: center;
  background: rgba(255, 255, 255, 0.75);
  border-radius: 10px;
  padding: 12px 14px;
  flex-wrap: wrap;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
  transition: background-color 0.2s ease-in-out;
}
.admin-list li:hover {
  background: rgba(0, 0, 0, 0.02);
}
.admin-list li a {
  color: rgb(57, 144, 155);
}
.admin-name {
  cursor: pointer;
  flex: 1;
  min-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 文件行：图标 + 两行信息（名称 / 日期·大小）+ 操作组，照前端 .file-item 的分层来，
   不再把名称、大小、四个按钮全挤在一行。 */
.admin-file-row {
  padding: 14px 16px;
}
.admin-file-icon {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.admin-file-icon svg,
.admin-file-icon img {
  display: block;
}
.admin-file-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.admin-file-name {
  font-size: 16px;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-folder-name {
  cursor: pointer;
}
.admin-file-meta {
  color: dimgray;
  font-size: 13px;
  line-height: 1.5;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.admin-file-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
  margin-left: auto;
}
.admin-up-row {
  cursor: pointer;
}
/* 受保护勾选行：整行可点，复选框 + 文件夹图标 + 名称 + 状态 pill */
.admin-check-row {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  cursor: pointer;
}
.admin-check-row input[type="checkbox"] {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  accent-color: rgb(57, 144, 155);
}
.admin-prot-tag {
  background: rgba(57, 144, 155, 0.12);
  color: rgb(45, 115, 124);
  border-radius: 50px;
  padding: 2px 10px;
  font-size: 12px;
  white-space: nowrap;
}
/* 文件树：展开符 + 半尺寸图标 + 名称 + pill；缩进按深度，窄屏靠省略号不溢出。
   展开符样式需压过 .admin-page button 的通用规则，故用 .admin-page 前缀提特异性。 */
.admin-tree-row {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  box-sizing: border-box;
}
.admin-page .admin-tree-exp {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  color: dimgray;
}
.admin-page .admin-tree-exp:disabled {
  cursor: default;
  opacity: 0.5;
}
.admin-tree-row .admin-tree-check {
  flex: 1;
  min-width: 0;
  width: auto;
}
.admin-tree-check .admin-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 树图标取保护列表图标（36px）的一半：18px，仍用同一文件夹图形 */
.admin-tree-icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.admin-tree-icon .file-icon {
  width: auto;
  height: auto;
  padding: 0;
  margin: 0;
  display: flex;
}
.admin-tree-icon svg {
  width: 18px;
  height: 18px;
  display: block;
}
.admin-tree-covered {
  color: dimgray;
  font-size: 12px;
  white-space: nowrap;
  flex-shrink: 0;
}
.admin-tree-status,
.admin-tree-empty {
  color: dimgray;
  font-size: 13px;
  padding-top: 2px;
  padding-bottom: 2px;
}
.admin-subhead {
  font-size: 15px;
  margin: 20px 0 4px;
}
.admin-box {
  background: rgba(255, 255, 255, 0.75);
  border-radius: 10px;
  padding: 16px;
  margin: 16px 0;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}
.admin-box h3 {
  margin: 0 0 12px;
  font-size: 16px;
}
.admin-box pre {
  background: whitesmoke;
  padding: 12px;
  overflow-x: auto;
  border-radius: 8px;
}
.admin-danger {
  color: #c00;
}
.admin-empty {
  color: dimgray;
  margin: 16px 0;
  padding: 28px 16px;
  text-align: center;
  border: 2px dashed #ddd;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.5);
}
.admin-rules {
  background: whitesmoke;
  padding: 12px 14px;
  border-radius: 10px;
}
.admin-user-row label {
  white-space: nowrap;
  font-size: 14px;
}
.admin-user-row strong {
  min-width: 80px;
}
.admin-page .admin-user-row input[type="password"] {
  width: 160px;
  flex: none;
}
.admin-picker-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  z-index: 100;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 40px 16px;
  overflow-y: auto;
  box-sizing: border-box;
}
.admin-picker {
  background: rgba(255, 255, 255, 0.97);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  padding: 24px;
  width: 100%;
  max-width: 640px;
  max-height: 80vh;
  overflow-y: auto;
  box-sizing: border-box;
}

/* 手动复制兜底框里的只读输入框：整段地址可点选/长按复制。 */
.manual-copy-input {
  width: 100%;
  box-sizing: border-box;
  margin-top: 10px;
  padding: 10px 12px;
  font-size: 14px;
  color: #222;
  background: #f6f6f6;
  border: 1px solid #ddd;
  border-radius: 8px;
}
.admin-picker h3 {
  margin: 0 0 12px;
  font-size: 16px;
}
/* 删除文件夹确认框：危险操作用红字标题 + 红色感叹号徽标，
   与行内红色「删除」文字按钮同色系；确认删除是实心红按钮。 */
.admin-delete-confirm {
  max-width: 480px;
}
.admin-delete-confirm-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.admin-delete-confirm-head h3 {
  margin: 0;
  color: #c00;
}
.admin-delete-confirm-icon {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  line-height: 28px;
  text-align: center;
  font-size: 18px;
  font-weight: 700;
  color: #fff;
  background: #c00;
  border-radius: 50%;
}
.admin-delete-confirm-name {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 700;
  word-break: break-all;
}
.admin-delete-confirm-desc {
  margin: 0 0 8px;
  color: #444;
}
.admin-delete-confirm-list {
  margin: 0 0 16px;
  padding-left: 20px;
  color: #444;
}
.admin-delete-confirm-list li {
  margin: 4px 0;
}
.admin-delete-confirm-actions {
  justify-content: flex-end;
}
.admin-btn-danger {
  padding: 10px 24px;
  background: #c00;
  color: #fff;
  border: 0;
  border-radius: 50px;
  cursor: pointer;
  box-shadow: 2px 4px 6px rgba(0, 0, 0, 0.3);
}
.admin-btn-danger:disabled {
  opacity: 0.6;
  cursor: default;
}
/* 选择行整行可点；选中态用更高特异性压过列表行的 hover 背景 */
.admin-picker-row {
  cursor: pointer;
}
.admin-list li.admin-picker-selected,
.admin-picker-selected {
  background: rgba(57, 144, 155, 0.12);
}
@media (max-width: 600px) {
  .admin-console {
    padding: 16px;
  }
  .admin-login {
    margin-top: 40px;
    padding: 24px 16px;
  }
  .admin-who {
    margin-left: 0;
  }
  /* 窄屏下操作组另起一行，不跟名称挤在同一行 */
  .admin-file-actions {
    margin-left: 0;
    flex-basis: 100%;
  }
  /* 上传限制卡片窄屏单列 */
  .admin-limit-grid {
    grid-template-columns: 1fr;
  }
  /* 窄屏下侧栏收成顶部横向滚动导航 */
  .admin-layout {
    flex-direction: column;
    gap: 12px;
  }
  .admin-sidebar {
    flex: none;
    position: static;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    flex-direction: row;
    align-items: center;
    gap: 6px;
    overflow-x: auto;
    padding-bottom: 4px;
    scrollbar-width: none;
  }
  .admin-sidebar::-webkit-scrollbar {
    display: none;
  }
  .admin-sidebar .admin-nav-group {
    display: contents;
  }
  .admin-sidebar .admin-nav-group-title,
  .admin-sidebar .admin-nav-status {
    display: none;
  }
  .admin-page .admin-nav-item {
    flex: none;
    width: auto;
    white-space: nowrap;
  }
  /* 概览卡片窄屏两列 */
  .admin-ov-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* Admin upload queue: layout matches the starship layer; palette uses
   the original light language. */
.admin-upload-row {
  border: 1px solid #ddd;
  border-radius: 10px;
  padding: 10px 12px;
  margin: 10px 0;
}
.admin-upload-row-top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.admin-upload-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-upload-pill {
  flex: none;
  font-size: 13px;
  padding: 2px 10px;
  border-radius: 50px;
  background: whitesmoke;
}
.admin-upload-pill-uploading {
  background: rgba(57, 144, 155, 0.12);
  color: rgb(45, 115, 124);
}
.admin-upload-pill-done {
  color: #1a7a1a;
  background: rgba(26, 122, 26, 0.08);
}
.admin-upload-pill-failed {
  color: #c00;
  background: rgba(204, 0, 0, 0.07);
}
.admin-upload-pill-skipped {
  color: #92600a;
  background: rgba(217, 164, 65, 0.16);
}
.admin-upload-pill-cleaned {
  color: #5b21b6;
  background: rgba(124, 58, 237, 0.10);
}
/* 分享管理（2026-12-18 重设计）：每条分享三层卡片——标题层
   （类型图标+文件名+路径小字+状态徽章）、状态层（链接/有效期/
   提取码/短链数）、操作层（复制主按钮+次级+更多菜单收低频危险
   操作）。筛选行一条工具栏。 */
.share-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px 14px;
  margin: 14px 0;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.6);
  border: 1px solid rgba(57, 144, 155, 0.14);
  border-radius: 14px;
}
.share-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: #4d5a61;
  min-width: 0;
}
.share-filter-field select {
  height: 40px;
  max-width: 280px;
  min-width: 0;
  text-overflow: ellipsis;
}
.share-filter-count {
  font-size: 13px;
  color: #4d5a61;
  padding-bottom: 10px;
}
.admin-page .share-purge-btn {
  margin-left: auto;
  min-height: 40px;
  padding: 8px 16px;
  border-radius: 999px;
  background: transparent;
  color: #b3261e;
  border: 1px solid rgba(179, 38, 30, 0.4);
  cursor: pointer;
}
.admin-page .share-purge-btn:hover:not(:disabled) {
  background: rgba(179, 38, 30, 0.08);
}
.admin-list li.share-row {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  flex-wrap: nowrap;
  gap: 10px;
  min-width: 0;
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(57, 144, 155, 0.14);
  border-radius: 16px;
  padding: 16px 18px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}
.share-card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.share-kind-icon {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgb(45, 115, 124);
  background: transparent;
}
.share-kind-icon.is-file {
  color: #5b4a8a;
  background: rgba(124, 92, 191, 0.12);
}
.share-kind-icon svg { width: 22px; height: 22px; }
.share-card-titles { flex: 1; min-width: 0; }
.share-card-title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.share-card-path {
  font-size: 12.5px;
  color: #4d5a61;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.share-status-pill,
.share-type-pill {
  flex: none;
  font-size: 12.5px;
  font-weight: 600;
  padding: 3px 11px;
  border-radius: 999px;
  background: whitesmoke;
}
.share-status-active {
  color: #146c2e;
  background: rgba(26, 122, 26, 0.12);
}
.share-status-expired {
  color: #8a4b00;
  background: rgba(255, 145, 0, 0.16);
}
.share-status-disabled {
  color: #4d5a61;
  background: rgba(0, 0, 0, 0.08);
}
.share-status-locked {
  color: #7a5200;
  background: rgba(255, 193, 7, 0.22);
}
.share-card-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  min-width: 0;
  font-size: 13px;
  color: #4d5a61;
}
.share-card-link {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  user-select: all;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.share-meta-item { flex: none; }
.share-card-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
}
.share-actions-spacer { flex: 1; }
.admin-page .share-btn-primary {
  min-height: 40px;
  padding: 8px 22px;
  border: 0;
  border-radius: 999px;
  background: rgb(45, 115, 124);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(45, 115, 124, 0.35);
}
.admin-page .share-btn-primary:hover:not(:disabled) {
  background: rgb(36, 94, 102);
}
.admin-page .share-btn {
  min-height: 40px;
  padding: 8px 18px;
  border-radius: 999px;
  border: 1px solid rgba(57, 144, 155, 0.45);
  background: rgba(255, 255, 255, 0.7);
  color: rgb(36, 94, 102);
  font-size: 14px;
  cursor: pointer;
}
.admin-page .share-btn:hover:not(:disabled) {
  background: rgba(57, 144, 155, 0.12);
}
.admin-page .share-btn-ghost {
  border-color: transparent;
  background: transparent;
  color: #4d5a61;
}
.share-menu-wrap { position: relative; }
.share-menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 59;
}
.share-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6px);
  z-index: 60;
  display: flex;
  flex-direction: column;
  min-width: 190px;
  padding: 6px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid rgba(0, 0, 0, 0.1);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
}
.admin-page .share-menu button {
  min-height: 40px;
  padding: 8px 12px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  text-align: left;
  font-size: 14px;
  color: #24292f;
  cursor: pointer;
}
.admin-page .share-menu button:hover:not(:disabled) {
  background: rgba(57, 144, 155, 0.1);
}
.admin-page .share-menu .share-menu-danger {
  color: #b3261e;
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 0 0 9px 9px;
}
.share-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 0 2px;
  border-top: 1px dashed rgba(0, 0, 0, 0.14);
  min-width: 0;
}
.share-detail-section { min-width: 0; }
.share-detail-section h4 {
  margin: 0 0 8px;
  font-size: 14px;
}
.share-detail code { user-select: all; word-break: break-all; }
.share-link-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.share-link-code {
  flex: 1 1 260px;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(57, 144, 155, 0.08);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.share-code-section {
  padding: 12px;
  border-radius: 14px;
  background: rgba(57, 144, 155, 0.06);
  border: 1px solid rgba(57, 144, 155, 0.16);
}
.share-code-row,
.share-code-edit-row,
.share-code-subrow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.share-code-subrow { margin-top: 8px; }
.share-code-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 3px;
  line-height: 1.2;
  padding: 6px 14px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.85);
  color: rgb(36, 94, 102);
  user-select: all;
}
.admin-page .share-code-eye {
  min-width: 44px;
  min-height: 44px;
  padding: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.share-code-eye svg { width: 21px; height: 21px; display: block; }
.admin-page .share-code-input {
  flex: 1 1 180px;
  min-width: 0;
  min-height: 44px;
  box-sizing: border-box;
  padding: 9px 14px;
  border-radius: 999px;
  border: 1px solid rgba(57, 144, 155, 0.5);
  background: rgba(255, 255, 255, 0.9);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 17px;
  letter-spacing: 2px;
  color: #24292f;
}
.share-code-hint,
.share-code-legacy {
  font-size: 13px;
  color: #4d5a61;
  margin-top: 8px;
}
.share-code-legacy { margin-top: 0; }
.admin-page .share-code-danger { color: #b3261e; }
.admin-page .share-code-danger:hover:not(:disabled) {
  background: rgba(179, 38, 30, 0.08);
}
.share-nocode-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
}
.share-nocode-label input { width: 18px; height: 18px; }
.share-shortlink-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(57, 144, 155, 0.06);
  font-size: 13px;
}
.share-shortlink-row code {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  user-select: all;
}
@media (max-width: 600px) {
  .share-filter-field { flex: 1 1 140px; }
  .share-filter-field select { max-width: none; width: 100%; }
  .admin-page .share-purge-btn { margin-left: 0; }
  .share-row { padding: 14px; }
  .share-card-actions .share-btn-primary,
  .share-card-actions .share-btn { flex: 1 1 auto; }
  .share-code-value { flex: 1 1 100%; text-align: center; }
  .share-code-row .share-btn,
  .share-code-row .share-btn-primary { flex: 1 1 auto; }
  .share-actions-spacer { display: none; }
}
.admin-progress {
  height: 8px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.08);
  overflow: hidden;
  margin: 8px 0;
}
.admin-progress-fill {
  height: 100%;
  background: rgb(57, 144, 155);
  transition: width 0.2s ease;
}
.admin-upload-row-bottom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.admin-upload-meta {
  color: dimgray;
}
.admin-upload-note {
  color: #2c2c2c;
}
.admin-upload-error {
  color: #c00;
}
.admin-upload-actions {
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.admin-upload-actions button {
  font-size: 13px;
  padding: 4px 10px;
}
.admin-upload-batchbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 12px;
}
.admin-upload-totalbar {
  flex: 1 1 100%;
}
.admin-upload-total {
  font-size: 13px;
  color: dimgray;
}

/* Theme skin cards (admin skin tab): light base palette. */
.admin-skin-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
}
.admin-skin-card {
  flex: 1 1 240px;
  border: 1px solid #ddd;
  border-radius: 12px;
  padding: 16px;
  background: whitesmoke;
}
.admin-skin-card.on {
  border-color: rgb(57, 144, 155);
}
.admin-skin-current {
  display: inline-block;
  font-size: 13px;
  padding: 2px 10px;
  border-radius: 50px;
  background: rgba(57, 144, 155, 0.12);
  color: rgb(45, 115, 124);
}

/* 统计排行（2026-12-28 重设计）：这页只回答三件事——多少人
   打开、下载了什么、相册多少人看。排行行单行干净：排名、
   类型图标、文件名+路径次行、右侧数字右对齐同基线；无类型
   徽章、无来源胶囊、0 留空、下载拆分只在悬停提示。
   original 浅色语言，starship 覆盖在 skin-starship.css。
   浅色一律显式字面值。 */
.stats-intro { margin: 4px 0 2px; font-size: 14px; color: #4d5a61; }
.stats-range { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 10px 0 4px; }
.admin-page .stats-range-btn { border-radius: 50px; padding: 8px 18px; cursor: pointer; }
.admin-page .stats-range-btn.on { background: rgb(44, 125, 134); color: #fff; }
.admin-page .stats-refresh { margin-left: auto; border-radius: 50px; cursor: pointer; }
/* 顶部三卡：数字最大、标签次之、注脚最小，一眼读完。 */
.stats-totals { grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: stretch; margin: 12px 0 8px; }
.stats-totals .admin-ov-card { min-width: 0; padding: 16px 18px 14px; }
.stats-totals .admin-ov-num { font-size: 30px; line-height: 1.15; font-variant-numeric: tabular-nums; }
.stats-totals .admin-ov-label { margin-top: 2px; font-size: 13px; color: #4c5a61; }
.stats-total-note { margin-top: 3px; font-size: 12px; line-height: 1.45; color: #84929a; }
.stats-secondary { margin: 0 2px; font-size: 12px; color: #84929a; }
/* 趋势双面板：文件 / 相册分开，不混柱。 */
.stats-trends { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 14px; margin: 14px 0 4px; }
.stats-trend { padding: 14px 18px 10px; border-radius: 14px; background: rgba(255, 255, 255, 0.75); min-width: 0; }
.stats-trend-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.stats-trend-title { font-size: 14px; font-weight: 650; }
.stats-trend-legend { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #84929a; }
.stats-dot { width: 8px; height: 8px; border-radius: 2px; display: inline-block; margin-left: 10px; }
.stats-dot:first-child { margin-left: 0; }
.stats-dot-opens, .stats-bar-opens { background: #3b82f6; }
.stats-dot-downloads, .stats-bar-downloads { background: #22c55e; }
.stats-dot-album, .stats-bar-album { background: #f59e0b; }
.stats-trend-readout { margin: 6px 0 0; font-size: 13px; font-weight: 600; color: #2c3e44; font-variant-numeric: tabular-nums; }
.stats-trend-chart { display: flex; align-items: stretch; gap: 2px; height: 104px; margin-top: 8px; padding: 0 10px; box-sizing: border-box; }
.admin-page .stats-trend-col { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; background: none; border: none; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; border-radius: 8px 8px 0 0; min-height: 0; }
.stats-trend-col:hover, .stats-trend-col:focus-visible { background: rgba(57, 144, 155, 0.08); }
.stats-trend-col.on { background: rgba(57, 144, 155, 0.13); }
.stats-trend-col.on .stats-trend-day { color: rgb(44, 125, 134); font-weight: 700; }
.stats-trend-bars { flex: 1; display: flex; align-items: flex-end; justify-content: center; gap: 1px; border-bottom: 1px solid rgba(0, 0, 0, 0.1); }
.stats-trend-bar { width: 30%; max-width: 10px; border-radius: 3px 3px 0 0; }
.stats-bar-single { width: 46%; max-width: 16px; }
.stats-trend-day { height: 18px; line-height: 18px; font-size: 10px; text-align: center; color: #84929a; white-space: nowrap; overflow: visible; }
.stats-trend-col.is-first .stats-trend-day { text-align: left; }
.stats-trend-col.is-last .stats-trend-day { text-align: right; }
.stats-trend-folded, .stats-trend-empty { margin: 6px 0 4px; font-size: 12px; color: #84929a; }
/* 排行：区头一行，表体只剩名字与数字。 */
.stats-rank-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px 16px; flex-wrap: wrap; margin: 20px 2px 8px; font-size: 15px; font-weight: 650; }
.stats-rank-legend { font-size: 12px; font-weight: 400; color: #84929a; }
.stats-album-head { margin-top: 24px; }
.stats-table-wrap { overflow-x: auto; border-radius: 14px; background: rgba(255, 255, 255, 0.75); }
.stats-table { width: 100%; min-width: 560px; border-collapse: collapse; table-layout: fixed; font-size: 14px; }
.stats-table th, .stats-table td { box-sizing: border-box; padding: 10px 16px; text-align: left; border-bottom: 1px solid rgba(0, 0, 0, 0.06); vertical-align: middle; }
.stats-table thead th { padding-top: 12px; padding-bottom: 8px; font-size: 12px; font-weight: 500; color: #84929a; white-space: nowrap; }
.stats-table tbody tr:last-child td { border-bottom: none; }
.stats-table tbody tr:hover { background: rgba(57, 144, 155, 0.06); }
.stats-table th:nth-child(1) { width: 48px; }
.stats-file-table th:nth-child(3), .stats-file-table th:nth-child(4) { width: 96px; }
.stats-album-table th:nth-child(3), .stats-album-table th:nth-child(4) { width: 88px; }
.stats-album-table th:nth-child(5) { width: 104px; }
.stats-rank { text-align: center !important; }
.stats-rank-num { font-size: 13px; color: #84929a; font-variant-numeric: tabular-nums; }
.stats-rank-num.is-top { color: rgb(44, 125, 134); font-weight: 700; }
.stats-name { display: flex; align-items: center; gap: 12px; min-width: 0; }
.stats-kind-icon { flex: none; display: inline-flex; }
.stats-name-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.stats-file-name { min-width: 0; font-size: 14px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
.stats-path { display: block; min-width: 0; font-size: 12px; color: #84929a; overflow-wrap: anywhere; line-height: 1.45; }
.stats-direct-note { color: #a16207; }
.stats-preview-btn { background: none; border: none; padding: 0; min-height: 0; cursor: zoom-in; border-radius: 9px; }
.stats-hover-preview { position: fixed; z-index: 400; width: 264px; pointer-events: none; background: rgba(255,255,255,0.92); border: 1px solid rgba(0,0,0,0.08); border-radius: 14px; box-shadow: 0 18px 44px rgba(15,40,50,0.28); padding: 8px; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); animation: stats-preview-in 0.14s ease-out; }
.stats-hover-preview img { display: block; width: 100%; max-height: 248px; object-fit: contain; border-radius: 9px; background: rgba(0,0,0,0.05); }
.stats-hover-preview-name { display: block; margin-top: 6px; font-size: 12px; color: #44565e; overflow-wrap: anywhere; line-height: 1.4; }
.stats-hover-preview.pinned { pointer-events: auto; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(88vw, 420px); z-index: 402; }
.stats-hover-preview.pinned img { max-height: 68vh; }
.stats-hover-preview-close { position: absolute; top: -12px; right: -12px; width: 36px; height: 36px; min-height: 36px; border-radius: 50%; border: none; background: rgb(44,125,134); color: #fff; font-size: 20px; line-height: 1; cursor: pointer; box-shadow: 0 6px 18px rgba(15,40,50,0.35); }
.stats-hover-preview-mask { position: fixed; inset: 0; z-index: 401; background: rgba(10,25,32,0.45); }
@keyframes stats-preview-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.stats-hover-preview.pinned { animation: none; }
.stats-num { text-align: right !important; white-space: nowrap; font-size: 15px; font-variant-numeric: tabular-nums; }
.stats-downloads, .stats-album-views { font-weight: 650; }
.admin-page .stats-table .stats-sort { display: inline-flex; align-items: center; justify-content: flex-end; width: 100%; background: none; padding: 4px 0; min-height: 0; font-size: 12px; font-weight: 500; color: inherit; cursor: pointer; border-radius: 6px; white-space: nowrap; }
.admin-page .stats-table .stats-sort:hover:not(:disabled) { color: rgb(44, 125, 134); }
.admin-page .stats-table .stats-sort.on { color: rgb(44, 125, 134); font-weight: 700; }
@media (max-width: 900px) {
  .stats-trends { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 640px) {
  .stats-totals { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .stats-totals .admin-ov-card { padding: 12px 10px 10px; }
  .stats-totals .admin-ov-num { font-size: 22px; }
  .stats-totals .admin-ov-label { font-size: 12px; }
  .stats-total-note { font-size: 10px; letter-spacing: -0.3px; white-space: nowrap; }
  .stats-trend { padding: 12px 14px 8px; }
  .stats-file-table, .stats-album-table { min-width: 0; }
  .admin-page .stats-refresh { margin-left: 0; }
  /* 窄屏纵向布局下主区须撑满列宽，否则排行表 min-width 会把整页撑宽 */
  .admin-main { width: 100%; box-sizing: border-box; }
  .stats-table-wrap { max-width: 100%; }
}
/* ==== 批次 C（2026-12-22 后台 UX）：热区/弹窗/撤销/搜索排序/
   导航渐隐/统计卡片/加载态/表单皮肤。浅色一律显式字面值。 ==== */
.admin-sr-only {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip: rect(0 0 0 0); white-space: nowrap;
}
/* 9 热区 ≥40px */
.admin-page button { min-height: 40px; cursor: pointer; }
.admin-page input[type="text"], .admin-page input[type="password"],
.admin-page input[type="number"], .admin-page input[type="search"],
.admin-page input:not([type]), .admin-page select { min-height: 40px; }
.admin-page .admin-nav-item { min-height: 44px; }
.admin-page .admin-tree-exp { width: 40px; height: 40px; min-height: 40px; }
.admin-file-actions a {
  display: inline-flex; align-items: center; min-height: 40px;
  padding: 0 8px;
}
.admin-check-row, .admin-check-inline, .switch-row {
  min-height: 44px; padding-top: 2px; padding-bottom: 2px;
  box-sizing: border-box;
}
.admin-check-inline {
  display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
  white-space: nowrap; font-size: 14px;
}
/* 21 checkbox/radio/select 皮肤统一 */
.admin-page input[type="checkbox"], .admin-page input[type="radio"] {
  width: 20px; height: 20px; flex: none; margin: 0;
  accent-color: #2c7d86; cursor: pointer;
}
.admin-page select { cursor: pointer; max-width: 100%; }
.admin-page button:focus-visible, .admin-page a:focus-visible,
.admin-page input:focus-visible, .admin-page select:focus-visible,
.admin-page summary:focus-visible {
  outline: 2px solid #2c7d86; outline-offset: 2px;
}
.admin-toast .admin-toast-close {
  min-width: 40px; min-height: 40px; padding: 0;
}
.admin-upload-actions button { min-height: 40px; padding: 6px 14px; }
.admin-page .stats-sort { min-height: 40px; padding: 6px 10px; }
.share-filter-field select { min-height: 44px; }
/* 16 说明收进 ? 展开 */
.admin-help { margin: 4px 0 12px; }
.admin-help > summary, .admin-help-box > summary {
  display: inline-flex; align-items: center; min-height: 40px;
  cursor: pointer; color: #2c7d86; font-size: 14px; list-style: none;
}
.admin-help > summary::before {
  content: "?"; display: inline-flex; align-items: center;
  justify-content: center; width: 20px; height: 20px; margin-right: 6px;
  border: 1px solid #2c7d86; border-radius: 50%; font-size: 12px;
}
.admin-help > summary::-webkit-details-marker,
.admin-help-box > summary::-webkit-details-marker { display: none; }
.admin-help p { color: #4d5a61; font-size: 14px; line-height: 1.6; margin: 4px 0; }
.admin-help-box > summary { font-size: 16px; font-weight: 700; color: #2c2c2c; }
/* 24 加载态统一 */
.admin-loading {
  display: flex; align-items: center; gap: 10px;
  padding: 18px 4px; color: #4d5a61; font-size: 15px;
}
.admin-spinner {
  flex: none; width: 20px; height: 20px; border-radius: 50%;
  border: 3px solid rgba(44, 125, 134, 0.25); border-top-color: #2c7d86;
  animation: admin-spin 0.8s linear infinite;
}
@keyframes admin-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .admin-spinner { animation: none; }
}
/* 28 文件搜索/排序 */
.admin-cwd { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.admin-file-toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
  margin: 10px 0 14px;
}
.admin-file-search {
  position: relative; display: flex; align-items: center; flex: 1 1 220px;
  min-width: 0;
}
.admin-file-search input {
  flex: 1; min-width: 0; width: 100%; box-sizing: border-box;
  background-color: #f5f5f5; border: none; border-radius: 16px;
  padding: 10px 14px; font-size: 16px; line-height: 24px; color: #2c2c2c;
}
.admin-file-search.has-search input {
  padding-right: 48px;
}
.admin-page .admin-search-clear {
  position: absolute; right: 2px; width: 40px; min-height: 40px;
  padding: 0; background: transparent; color: #4d5a61; border-radius: 50%;
}
.admin-file-count { font-size: 13px; color: #4d5a61; white-space: nowrap; }
.admin-file-sort { display: flex; gap: 6px; flex-wrap: wrap; }
.admin-page .admin-file-sort button {
  border-radius: 999px; padding: 8px 16px; background: #f5f5f5;
  color: #2c2c2c; font-size: 14px; white-space: nowrap;
}
.admin-page .admin-file-sort button.on {
  background: #2c7d86; color: #ffffff; font-weight: 700;
}
/* 4/5 通用弹窗 + 改名 + 撤销条 */
.admin-confirm-dialog, .admin-rename-dialog { max-width: 480px; }
.admin-confirm-body { color: #2c2c2c; line-height: 1.6; margin: 0 0 8px; }
.admin-rename-dialog label { display: block; font-size: 14px; margin-bottom: 6px; }
.admin-rename-dialog input {
  display: block; width: 100%; box-sizing: border-box;
  background-color: #f5f5f5; border: none; border-radius: 16px;
  padding: 10px 14px; font-size: 15px; color: #2c2c2c;
}
.admin-undo-bar {
  position: fixed; left: 50%; transform: translateX(-50%);
  bottom: calc(24px + env(safe-area-inset-bottom, 0px)); z-index: 210;
  display: flex; align-items: center; gap: 14px;
  width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box;
  padding: 10px 12px 10px 18px; border-radius: 14px;
  background: #2c2c2c; color: #ffffff;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35); font-size: 15px;
}
.admin-undo-text {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.admin-page .admin-undo-btn {
  flex: none; min-width: 76px; white-space: nowrap; min-height: 40px; padding: 8px 20px; border-radius: 999px;
  background: #2c7d86; color: #ffffff; font-weight: 700;
}
/* 分享卡/概览/统计类型图标：复用 MimeIcon 图形，徽章配色与
   starship tile 同色系、original 取柔和版。 */
.share-kind-icon .file-icon,
.admin-ov-act-icon .file-icon,
.stats-kind-icon .file-icon {
  width: auto;
  height: auto;
  padding: 7px;
  margin: 0;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.share-kind-icon .file-icon svg { fill: #fff; display: block; }
.admin-ov-act-icon,
.stats-kind-icon {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
}
.admin-ov-act-icon .file-icon,
.stats-kind-icon .file-icon { padding: 5px; border-radius: 9px; }
.admin-ov-act-icon .file-icon svg,
.stats-kind-icon .file-icon svg { fill: #fff; display: block; }
.share-kind-icon .tile-folder,
.admin-ov-act-icon .tile-folder,
.stats-kind-icon .tile-folder { background: linear-gradient(135deg, #2aa79b, #1f7a8c); }
.share-kind-icon .tile-audio,
.admin-ov-act-icon .tile-audio,
.stats-kind-icon .tile-audio { background: linear-gradient(135deg, #22d3ee, #a78bfa); }
.share-kind-icon .tile-video,
.admin-ov-act-icon .tile-video,
.stats-kind-icon .tile-video { background: linear-gradient(135deg, #00b8d4, #7c3aed); }
.share-kind-icon .tile-image,
.admin-ov-act-icon .tile-image,
.stats-kind-icon .tile-image { background: linear-gradient(135deg, #f472b6, #7c3aed); }
.share-kind-icon .tile-pdf,
.admin-ov-act-icon .tile-pdf,
.stats-kind-icon .tile-pdf { background: linear-gradient(135deg, #a78bfa, #6d28d9); }
.share-kind-icon .tile-doc,
.admin-ov-act-icon .tile-doc,
.stats-kind-icon .tile-doc { background: linear-gradient(135deg, #38bdf8, #0ea5e9); }
.share-kind-icon .tile-zip,
.admin-ov-act-icon .tile-zip,
.stats-kind-icon .tile-zip { background: linear-gradient(135deg, #f59e0b, #ec4899); }
.share-kind-icon .tile-apk,
.admin-ov-act-icon .tile-apk,
.stats-kind-icon .tile-apk { background: linear-gradient(135deg, #4ade80, #15803d); }
.share-kind-icon .tile-code,
.admin-ov-act-icon .tile-code,
.stats-kind-icon .tile-code { background: linear-gradient(135deg, #0ea5e9, #1d4ed8); }
.share-kind-icon .tile-other,
.admin-ov-act-icon .tile-other,
.stats-kind-icon .tile-other { background: linear-gradient(135deg, #64748b, #334155); }
/* 36 最近分享状态标 */
.admin-ov-act-status {
  flex: none; font-size: 12px; font-weight: 600;
  padding: 2px 10px; border-radius: 999px; white-space: nowrap;
}
.admin-ov-act-status.is-active { color: #146c2e; background: rgba(26, 122, 26, 0.12); }
.admin-ov-act-status.is-expired { color: #8a4b00; background: rgba(255, 145, 0, 0.16); }
.admin-ov-act-status.is-disabled { color: #4d5a61; background: rgba(0, 0, 0, 0.08); }
.admin-ov-act-status.is-locked { color: #7a5200; background: rgba(255, 193, 7, 0.22); }
/* 20 统计标签不折行 + 手机排序选择 */
.admin-ov-label { white-space: nowrap; }
.stats-sort-select { display: none; align-items: center; gap: 6px; font-size: 14px; }
.stats-table-wrap {
  -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
  mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
}
@media (max-width: 640px) {
  .stats-table-wrap { -webkit-mask-image: none; mask-image: none; background: transparent; overflow: visible; }
  .stats-sort-select { display: inline-flex; }
  .stats-table { min-width: 0; display: block; }
  .stats-table thead { display: none; }
  .stats-table tbody { display: block; }
  /* 手机卡片：首行排名+名字，次行数字靠右；0 不占位。 */
  .stats-table tbody tr {
    display: grid; grid-template-columns: 26px minmax(0, 1fr) auto auto;
    column-gap: 10px; row-gap: 8px; align-items: start;
    margin-bottom: 10px; padding: 14px 16px;
    background: rgba(255, 255, 255, 0.75); border-radius: 14px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
  }
  .stats-table.stats-album-table tbody tr {
    grid-template-columns: 26px minmax(0, 1fr) auto auto auto;
  }
  .stats-table td { border-bottom: none; padding: 0; min-width: 0; }
  .stats-table td.stats-rank { grid-column: 1; grid-row: 1; text-align: left !important; padding-top: 3px; }
  .stats-table td.stats-name { grid-column: 2 / -1; grid-row: 1; align-items: flex-start; }
  .stats-table td.stats-name .stats-kind-icon { margin-top: 1px; }
  .stats-table td.stats-num {
    grid-row: 2; display: flex; flex-direction: row;
    align-items: baseline; justify-content: flex-end; gap: 5px;
    text-align: right !important; font-size: 16px;
  }
  .stats-file-table td.stats-num:nth-child(3) { grid-column: 3; }
  .stats-file-table td.stats-num:nth-child(4) { grid-column: 4; }
  .stats-album-table td.stats-num:nth-child(3) { grid-column: 3; }
  .stats-album-table td.stats-num:nth-child(4) { grid-column: 4; }
  .stats-album-table td.stats-num:nth-child(5) { grid-column: 5; }
  .stats-table td.stats-num.stats-is-zero { display: none; }
  .stats-table td.stats-num::before {
    content: attr(data-label); font-size: 11px; font-weight: 400;
    color: #84929a; white-space: nowrap;
  }
}
/* 13 手机导航：边缘渐隐提示（滚到头自动消失） */
.admin-nav-shell { flex: 0 0 200px; position: sticky; top: 16px; min-width: 0; }
.admin-nav-shell .admin-sidebar { position: static; }
@media (max-width: 600px) {
  .admin-nav-shell { flex: none; position: relative; width: 100%; }
  .admin-nav-shell::before, .admin-nav-shell::after {
    content: ""; position: absolute; top: 0; bottom: 4px; width: 36px;
    z-index: 2; pointer-events: none; opacity: 1; transition: opacity 0.2s;
  }
  .admin-nav-shell::before {
    left: 0; background: linear-gradient(to right, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0));
  }
  .admin-nav-shell::after {
    right: 0; background: linear-gradient(to left, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0));
  }
  .admin-nav-shell.nav-at-start::before { opacity: 0; }
  .admin-nav-shell.nav-at-end::after { opacity: 0; }
  .admin-page .admin-nav-item { min-height: 44px; }
  .admin-ov-act-kind { display: none; }
}


/* 全盘搜索 + 定位高亮（后台）。 */
.admin-global-search-head {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 10px 4px; font-size: 14px; color: #173f45;
}
.admin-global-search-scope { color: #43545a; font-size: 13px; }
.admin-file-row.admin-search-highlight {
  outline: 2px solid rgb(57, 144, 155);
  outline-offset: -2px;
  background: rgba(57, 144, 155, 0.14);
  border-radius: 12px;
}

/* ---- 权限页（2026-12-25 重设计）：账号卡 + 结构化规则行 ---- */
.admin-perm-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 12px 0;
}
.admin-perm-stat {
  background: rgba(255, 255, 255, 0.65);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
  padding: 14px 16px;
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.admin-perm-stat strong { font-size: 26px; line-height: 1; color: #256b73; }
.admin-perm-stat span { font-size: 14px; color: #4d4d4d; }
.admin-perm-toolbar {
  display: flex;
  gap: 10px;
  margin: 0 0 14px;
  flex-wrap: wrap;
}
.admin-perm-toolbar input { flex: 1; min-width: 180px; }
.admin-perm-card {
  background: rgba(255, 255, 255, 0.75);
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
  padding: 14px 16px;
  margin-bottom: 12px;
}
.admin-perm-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.admin-perm-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: rgb(57, 144, 155);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex-shrink: 0;
}
.admin-perm-user { font-size: 17px; overflow-wrap: anywhere; }
.admin-perm-role {
  font-size: 12px;
  padding: 2px 10px;
  border-radius: 50px;
  background: #e3eef0;
  color: #256b73;
}
.admin-perm-role.is-admin { background: #f7e8c3; color: #7a5b00; }
.admin-perm-role.is-off { background: #eee; color: #666; }
.admin-perm-count { font-size: 13px; color: #666; }
.admin-page .admin-perm-eye {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  color: #256b73;
}
.admin-perm-note { font-size: 14px; color: #555; margin: 10px 0 2px; }
.admin-perm-rules {
  list-style: none;
  padding: 0;
  margin: 10px 0 0;
  display: flex;
  flex-direction: column;
}
.admin-perm-rule {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 4px;
  border-top: 1px solid rgba(0, 0, 0, 0.07);
  min-width: 0;
}
.admin-page .admin-perm-path {
  background: transparent;
  padding: 6px 2px;
  text-align: left;
  overflow-wrap: anywhere;
  min-width: 0;
  flex: 1;
}
.admin-page .admin-perm-path:hover:not(:disabled) {
  background: transparent;
  color: #256b73;
  text-decoration: underline;
}
.admin-page .admin-perm-badge,
.admin-perm-badge {
  font-size: 13px;
  padding: 4px 12px;
  border-radius: 50px;
  white-space: nowrap;
  flex-shrink: 0;
}
.admin-page button.admin-perm-badge { min-height: 32px; }
.admin-perm-badge.is-read { background: #e3eef0; color: #1f5a63; }
.admin-page button.admin-perm-badge.is-read:hover:not(:disabled) { background: #cfe3e7; }
.admin-perm-badge.is-write { background: #256b73; color: #fff; }
.admin-page button.admin-perm-badge.is-write:hover:not(:disabled) { background: #1d565e; }
.admin-perm-badge.is-none { background: #f3d9d9; color: #8c1d1d; }
.admin-perm-badge.is-admin { background: #f7e8c3; color: #7a5b00; }
.admin-perm-badge.is-public { background: #e8e8e8; color: #444; }
.admin-perm-badge.is-traverse { background: #efe6f7; color: #5b3a8c; }
.admin-perm-badge.is-existing { background: #eee; color: #555; font-size: 12px; }
.admin-page .admin-perm-del {
  background: transparent;
  color: #b3261e;
  min-height: 40px;
  flex-shrink: 0;
}
.admin-page .admin-perm-del:hover:not(:disabled) { background: #f9e3e1; }
.admin-perm-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 10px;
}
.admin-perm-step {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
  min-width: 0;
}
.admin-perm-step-no {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgb(57, 144, 155);
  color: #fff;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.admin-perm-step label,
.admin-perm-step-label { font-size: 14px; font-weight: 600; }
.admin-perm-step select { width: 100%; }
.admin-perm-picked { font-size: 13px; color: #256b73; }
.admin-perm-access-cards { display: flex; gap: 8px; width: 100%; }
.admin-page .admin-perm-access-cards button {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 12px;
  text-align: left;
  border: 2px solid transparent;
  min-height: 40px;
}
.admin-perm-access-cards button span { font-size: 12px; color: #555; }
.admin-page .admin-perm-access-cards button.on {
  border-color: rgb(57, 144, 155);
  background: #e3eef0;
}
.admin-perm-picked-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.admin-perm-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #e3eef0;
  color: #1f5a63;
  border-radius: 50px;
  padding: 4px 6px 4px 12px;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.admin-page .admin-perm-chip button {
  background: transparent;
  padding: 2px 8px;
  border-radius: 50px;
  color: #1f5a63;
  min-height: 28px;
}
.admin-page .admin-perm-chip button:hover:not(:disabled) { background: #cfe3e7; }
.admin-perm-add-foot {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  flex-wrap: wrap;
}
.admin-perm-summary { flex: 1; font-size: 14px; color: #444; min-width: 200px; }
.admin-perm-batch {
  list-style: none;
  padding: 0;
  margin: 12px 0 0;
  font-size: 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.admin-perm-batch .is-added { color: #1f5a63; }
.admin-perm-batch .is-skipped { color: #666; }
.admin-perm-batch .is-invalid { color: #b3261e; }
.admin-perm-audit ul {
  list-style: none;
  padding: 0;
  margin: 8px 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
}
.admin-perm-audit-time { color: #666; margin-right: 8px; white-space: nowrap; }
.admin-picker-check { width: 18px; height: 18px; flex-shrink: 0; accent-color: rgb(57, 144, 155); }
.admin-picker-hasrule { opacity: 0.75; }
.admin-perm-preview-tree li { padding: 6px 10px; }
.admin-tree-exp-empty { display: inline-block; width: 28px; flex-shrink: 0; }
@media (max-width: 768px) {
  .admin-perm-steps { grid-template-columns: 1fr; }
  .admin-perm-stats { gap: 8px; }
  .admin-perm-stat { padding: 10px 12px; }
  .admin-perm-stat strong { font-size: 20px; }
  .admin-page .admin-perm-eye { margin-left: 0; }
  .admin-perm-rule { flex-wrap: wrap; }
}

/* ---- 权限页第二轮打磨（2026-12-25）：折叠卡/下拉权限/紧凑概览 ---- */
.admin-perm-topbar {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  margin: 10px 0 14px;
}
.admin-perm-stats {
  display: inline-flex; align-items: baseline; gap: 7px; flex-wrap: nowrap;
  white-space: nowrap; margin: 0; padding: 8px 14px; font-size: 13.5px;
  color: #43545a; background: rgba(255,255,255,0.55);
  border: 1px solid rgba(57,144,155,0.16); border-radius: 999px;
  backdrop-filter: blur(8px);
}
.admin-perm-stats strong { font-size: 16px; color: #1f5a63; }
.admin-perm-dot { color: #9db8bc; }
.admin-perm-toolbar { margin: 0 0 0 auto; flex-wrap: nowrap; }
.admin-perm-toolbar input { flex: none; width: 190px; min-width: 0; }
.admin-perm-card { padding: 10px 16px; }
.admin-perm-card-head { flex-wrap: nowrap; }
.admin-page .admin-perm-collapse {
  display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0;
  background: transparent; padding: 4px 2px; text-align: left; border-radius: 10px;
}
.admin-page .admin-perm-collapse:hover:not(:disabled) { background: rgba(57,144,155,0.08); }
.admin-perm-chevron { flex: none; color: #256b73; transition: transform 0.25s ease; }
.admin-perm-card.is-collapsed .admin-perm-chevron { transform: rotate(-90deg); }
.admin-perm-user { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.admin-perm-role, .admin-perm-count { white-space: nowrap; flex: none; }
.admin-page .admin-perm-eye { flex: none; white-space: nowrap; }
.admin-perm-card-body {
  display: grid; grid-template-rows: 1fr; opacity: 1; visibility: visible;
  transition: grid-template-rows 0.28s ease, opacity 0.22s ease, visibility 0.28s;
}
.admin-perm-card.is-collapsed .admin-perm-card-body {
  grid-template-rows: 0fr; opacity: 0; visibility: hidden;
}
.admin-perm-card-inner { overflow: hidden; min-height: 0; }
.admin-perm-folder-icon {
  flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; border-radius: 8px;
  background: linear-gradient(135deg, #2aa79b, #1f7a8c);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.35);
}
.admin-perm-folder-icon .file-icon {
  width: auto; height: auto; padding: 0; margin: 0; background: transparent;
  display: flex;
}
.admin-perm-folder-icon svg { fill: #fff; display: block; }
.admin-page button.admin-perm-badge {
  display: inline-flex; align-items: center; gap: 3px; min-height: 36px;
}
.admin-page .admin-perm-del { color: #7d8a8e; padding: 8px 10px; }
.admin-page .admin-perm-del:hover:not(:disabled),
.admin-page .admin-perm-del:focus-visible {
  color: #b3261e; background: #f9e3e1;
}
.admin-perm-step { align-items: stretch; }
.admin-perm-step > button, .admin-perm-step select { width: 100%; box-sizing: border-box; }
.admin-page .admin-perm-step > button:disabled {
  background: rgba(57,144,155,0.10); color: #4d6a70; opacity: 1; cursor: not-allowed;
}
.admin-perm-step-hint { font-size: 12.5px; color: #5c6b70; white-space: nowrap; }
.admin-page select.admin-perm-access-select {
  appearance: none; -webkit-appearance: none; cursor: pointer;
  padding-right: 36px; color: #1f5a63; font-weight: 600;
  background-color: rgba(227,238,240,0.9);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23256b73' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 12px center;
  background-size: 16px;
}
.admin-perm-badge.is-existing { background: #dcebee; color: #17444c; font-weight: 600; }
.admin-picker-hasrule { opacity: 1; }
.admin-picker {
  background: rgba(255,255,255,0.82);
  backdrop-filter: blur(18px) saturate(1.4);
  -webkit-backdrop-filter: blur(18px) saturate(1.4);
  border: 1px solid rgba(255,255,255,0.65);
  border-radius: 16px;
}
.admin-picker-tools {
  display: flex; gap: 8px; align-items: center; margin: 0 0 10px; flex-wrap: wrap;
}
.admin-picker-tools input { flex: 1; min-width: 140px; }
.admin-picker-tools button { flex: none; }
.admin-picker .admin-list { gap: 4px; }
.admin-picker .admin-list li { padding: 5px 10px; border-radius: 10px; }
.admin-picker .admin-tree-row { min-height: 40px; }
.admin-page .admin-picker .admin-tree-exp { width: 40px; height: 40px; min-height: 40px; flex: none; }
.admin-picker-check {
  appearance: none; -webkit-appearance: none; width: 22px; height: 22px;
  flex: none; margin: 0; border: 2px solid rgba(57,144,155,0.55);
  border-radius: 6px; background: rgba(255,255,255,0.85); cursor: pointer;
  display: inline-grid; place-content: center;
}
.admin-picker-check:checked { background: rgb(57,144,155); border-color: rgb(57,144,155); }
.admin-picker-check:checked::after {
  content: ""; width: 11px; height: 6px;
  border-left: 2.5px solid #fff; border-bottom: 2.5px solid #fff;
  transform: rotate(-45deg) translate(1px,-1px);
}
.admin-picker-check:disabled { opacity: 0.45; cursor: not-allowed; }
.admin-perm-timeline { position: relative; gap: 0 !important; }
.admin-perm-timeline-item {
  position: relative; display: flex; gap: 10px; align-items: baseline;
  padding: 7px 0 7px 20px; flex-wrap: wrap;
}
.admin-perm-timeline-item::before {
  content: ""; position: absolute; left: 5px; top: 0; bottom: 0;
  width: 2px; background: rgba(57,144,155,0.22);
}
.admin-perm-timeline-item:first-child::before { top: 14px; }
.admin-perm-timeline-item:last-child::before { bottom: calc(100% - 14px); }
.admin-perm-timeline-dot {
  position: absolute; left: 0; top: 12px; width: 12px; height: 12px;
  border-radius: 50%; background: #2aa79b; border: 2px solid #fff;
  box-shadow: 0 0 0 1px rgba(57,144,155,0.35); z-index: 1;
}
.admin-perm-timeline-dot.is-delete { background: #c0392b; }
.admin-perm-timeline-dot.is-change { background: #d99a16; }
.admin-perm-audit-time { margin: 0; font-size: 12.5px; color: #5c6b70; font-variant-numeric: tabular-nums; }
.admin-perm-audit-main { flex: 1; min-width: 180px; }
.admin-perm-audit-main code { overflow-wrap: anywhere; }
.admin-perm-audit-detail { color: #43545a; }
@media (max-width: 768px) {
  .admin-perm-topbar { gap: 10px; }
  .admin-perm-stats { font-size: 12.5px; padding: 7px 12px; }
  .admin-perm-toolbar { margin-left: 0; width: 100%; }
  .admin-perm-toolbar input { flex: 1; width: auto; }
  .admin-perm-card { padding: 8px 12px; }
  .admin-page .admin-perm-eye { margin-left: 0; padding: 8px 8px; }
  .admin-perm-count { display: none; }
  .admin-perm-role { display: none; }
  .admin-perm-avatar { width: 30px; height: 30px; font-size: 14px; }
  .admin-perm-eye span { display: none; }
  .admin-perm-rule { flex-wrap: nowrap; }
  .admin-page .admin-perm-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; overflow-wrap: normal; }
  .admin-picker { padding: 18px 14px; }
  .admin-perm-rule { gap: 6px; }
  .admin-page .admin-perm-path { padding: 6px 0; }
  .admin-page button.admin-perm-badge { padding: 4px 8px; }
  .admin-page .admin-perm-del { padding: 8px 4px; }
}
@media (prefers-reduced-motion: reduce) {
  .admin-perm-card-body, .admin-perm-chevron { transition: none; }
}

/* ==== 分享页优化（2026-12-28）：新建分享分行、文件夹树形筛选、
   自研下拉。浅色一律显式字面值；星际覆盖在 skin-starship.css。 ==== */
.share-create {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) 168px auto auto;
  grid-template-areas:
    "folder folder folder folder"
    "code expiry nocode generate";
  gap: 12px 14px;
  align-items: end;
}
.share-create-folder { grid-area: folder; }
.share-create-code { grid-area: code; }
.share-create-expiry { grid-area: expiry; }
.share-create-nocode { grid-area: nocode; }
.share-create-btn { grid-area: generate; }
.share-create-field {
  display: flex; flex-direction: column; gap: 5px; min-width: 0;
}
.share-create-label {
  font-size: 12px; color: #4d5a61; line-height: 1.3;
}
.share-create-code input {
  width: 100%; box-sizing: border-box; min-height: 44px;
  background-color: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(22, 48, 58, 0.16); border-radius: 14px;
  padding: 10px 13px; font-size: 15px; color: #16303a;
}
.share-create-code input:disabled { opacity: 0.45; }
.admin-page .share-folder-field {
  display: flex; align-items: center; gap: 10px; width: 100%;
  box-sizing: border-box; min-height: 52px; padding: 8px 14px;
  text-align: left; cursor: pointer;
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(22, 48, 58, 0.16); border-radius: 14px;
  color: #16303a; box-shadow: 0 6px 18px -12px rgba(28, 78, 88, 0.35);
}
.admin-page .share-folder-field:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.95);
}
.share-folder-field-text {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px;
}
.share-folder-field-name {
  font-size: 15px; font-weight: 600; line-height: 1.35;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.share-folder-field-path {
  font-size: 12px; color: #5c6b70; line-height: 1.35;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.share-folder-field-action {
  flex: none; font-size: 13px; font-weight: 600; color: #256b73;
  background: rgba(57, 144, 155, 0.12); border-radius: 999px;
  padding: 5px 12px; white-space: nowrap;
}
.share-nocode-label {
  display: inline-flex; align-items: center; gap: 7px;
  min-height: 44px; font-size: 14px; color: #2c454e;
  cursor: pointer; white-space: nowrap;
}
.admin-page .share-create-btn {
  min-height: 44px; padding: 10px 26px; white-space: nowrap;
}
.share-folder-field .admin-perm-folder-icon,
.share-tree-btn .admin-perm-folder-icon,
.share-tree-panel .admin-perm-folder-icon {
  width: 24px; height: 24px; background: transparent; box-shadow: none;
}
.share-folder-field .admin-perm-folder-icon svg,
.share-tree-btn .admin-perm-folder-icon svg,
.share-tree-panel .admin-perm-folder-icon svg { fill: #20242a; }
/* 自研下拉（有效期/状态）：按钮 + 浮层菜单，贴主题禁裸原生灰底 */
.admin-select { position: relative; }
.admin-page .admin-select-btn {
  display: flex; align-items: center; gap: 8px; width: 100%;
  box-sizing: border-box; min-height: 44px; padding: 10px 13px;
  text-align: left; cursor: pointer; font-size: 15px; color: #16303a;
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(22, 48, 58, 0.16); border-radius: 14px;
  box-shadow: 0 6px 18px -12px rgba(28, 78, 88, 0.35);
}
.admin-page .admin-select-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.95);
}
.admin-select-btn > .admin-select-btn-label {
  flex: 1; min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
.admin-select-btn > svg {
  flex: none; width: 16px; height: 16px; color: #256b73;
}
.admin-select-menu {
  position: absolute; left: 0; right: 0; top: calc(100% + 6px);
  z-index: 31; padding: 6px; display: flex; flex-direction: column; gap: 2px;
  background: rgba(250, 253, 253, 0.97);
  backdrop-filter: blur(18px) saturate(1.4);
  -webkit-backdrop-filter: blur(18px) saturate(1.4);
  border: 1px solid rgba(57, 144, 155, 0.22); border-radius: 14px;
  box-shadow: 0 18px 40px -14px rgba(28, 78, 88, 0.45);
}
.admin-page .admin-select-menu button {
  display: flex; align-items: center; gap: 8px; width: 100%;
  box-sizing: border-box; min-height: 40px; padding: 8px 12px;
  text-align: left; font-size: 14px; color: #16303a;
  background: transparent; border: none; border-radius: 9px; cursor: pointer;
}
.admin-page .admin-select-menu button:hover,
.admin-page .admin-select-menu button:focus-visible {
  background: rgba(57, 144, 155, 0.12);
}
.admin-page .admin-select-menu button.on {
  background: rgba(57, 144, 155, 0.16); font-weight: 700; color: #17444c;
}
.admin-select-menu button > span { flex: 1; min-width: 0; }
.admin-select-menu button > svg {
  flex: none; width: 16px; height: 16px; color: #256b73;
}
.share-pop-backdrop {
  position: fixed; inset: 0; z-index: 30; background: transparent;
}
/* 文件夹树形筛选 */
.share-filter-folder {
  position: relative; flex: 1 1 300px; max-width: 440px;
}
.share-filter-status { flex: 0 1 168px; min-width: 140px; }
.admin-page .share-tree-btn { min-height: 48px; }
.share-tree-btn-text {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0;
}
.share-tree-btn-name {
  font-size: 15px; font-weight: 600; line-height: 1.35;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.share-tree-btn-path {
  font-size: 11.5px; color: #5c6b70; line-height: 1.3;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.share-tree-panel {
  position: absolute; left: 0; top: calc(100% + 6px); z-index: 31;
  width: min(440px, calc(100vw - 48px)); box-sizing: border-box;
  padding: 10px; display: flex; flex-direction: column; gap: 8px;
  background: rgba(250, 253, 253, 0.97);
  backdrop-filter: blur(18px) saturate(1.4);
  -webkit-backdrop-filter: blur(18px) saturate(1.4);
  border: 1px solid rgba(57, 144, 155, 0.22); border-radius: 16px;
  box-shadow: 0 22px 48px -16px rgba(28, 78, 88, 0.5);
}
.share-tree-panel > input {
  width: 100%; box-sizing: border-box; min-height: 42px;
  background-color: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(22, 48, 58, 0.16); border-radius: 12px;
  padding: 9px 13px; font-size: 14px; color: #16303a;
}
.share-tree {
  list-style: none; margin: 0; padding: 0;
  max-height: min(46vh, 380px); overflow-y: auto;
  display: flex; flex-direction: column; gap: 2px;
}
.share-tree-row { display: flex; align-items: center; min-width: 0; }
.admin-page .share-tree-exp {
  flex: none; width: 32px; height: 40px; min-height: 40px; padding: 0;
  background: transparent; border: none; border-radius: 8px;
  color: #4d6a70; font-size: 13px; cursor: pointer;
}
.admin-page .share-tree-exp:hover:not(:disabled) {
  background: rgba(57, 144, 155, 0.12);
}
.share-tree-exp-spacer { flex: none; width: 32px; }
.admin-page .share-tree-main {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px;
  min-height: 40px; padding: 6px 10px; text-align: left;
  background: transparent; border: none; border-radius: 10px;
  font-size: 14px; color: #16303a; cursor: pointer;
}
.admin-page .share-tree-main:hover:not(:disabled),
.admin-page .share-tree-main:focus-visible {
  background: rgba(57, 144, 155, 0.10);
}
.admin-page .share-tree-main.on {
  background: rgba(57, 144, 155, 0.16); font-weight: 700; color: #17444c;
}
.share-tree-text {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0;
}
.share-tree-name {
  flex: 1; min-width: 0; line-height: 1.35;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.share-tree-text .share-tree-name { flex: none; }
.share-tree-path {
  font-size: 11.5px; font-weight: 400; color: #5c6b70; line-height: 1.3;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.share-tree-count {
  flex: none; font-size: 12px; color: #4d6a70;
  background: rgba(57, 144, 155, 0.10); border-radius: 999px;
  padding: 1px 8px; font-variant-numeric: tabular-nums;
}
.share-tree-check { flex: none; width: 16px; height: 16px; color: #256b73; }
.share-tree-empty {
  padding: 14px 6px; text-align: center; font-size: 13px; color: #5c6b70;
}
@media (max-width: 768px) {
  .share-create {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      "folder folder"
      "code code"
      "expiry nocode"
      "generate generate";
  }
  .admin-page .share-create-btn { width: 100%; }
  .share-filter-folder { flex: 1 1 100%; max-width: none; }
  .share-filter-status { flex: 1 1 150px; }
  .share-tree-panel { width: 100%; }
}
</style>
