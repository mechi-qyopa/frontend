<template>
  <view class="page" :style="pageStyle">
    <view class="book-header">
      <view class="back-button" aria-label="返回" role="button" @click="goBack" />
      <view class="book-title"><text>{{ editingId ? '编辑流水' : '默认账本' }}</text><text class="book-subtitle">{{ editingId ? '修改金额、备注或分类' : (mascots ? '记录每一笔收支喵～' : '记录每一笔收支') }}</text></view>
      <image v-if="headerCat" class="book-icon-image" :src="headerCat" mode="aspectFit" />
      <view v-else class="book-icon"><u-icon name="edit-pen" size="22" /></view>
    </view>

    <view class="type-switch">
      <view class="type-indicator" :class="{ 'indicator-right': form.transactionType === 'INCOME' }" />
      <view :class="['type', { active: form.transactionType === 'EXPENSE' }]" role="button" aria-label="记支出" @click="selectType('EXPENSE')"><text>支出</text></view>
      <view :class="['type', { active: form.transactionType === 'INCOME' }]" role="button" aria-label="记收入" @click="selectType('INCOME')"><text>收入</text></view>
    </view>

    <view class="category-section">
      <view class="category-tools">
        <scroll-view scroll-x class="template-scroll" :show-scrollbar="false">
          <view class="template-row">
            <view v-for="tpl in templates" :key="tpl.id" class="template-chip" @click="applyTemplate(tpl)" @longpress="removeTemplate(tpl)">
              <text>{{ templateLabel(tpl) }}</text>
            </view>
            <view class="template-chip save-chip" @click="openSaveTemplate"><text>存为模板</text></view>
          </view>
        </scroll-view>
        <text v-if="templates.length" class="template-hint">轻点填入 · 长按删除</text>
      </view>
      <view v-if="categoryPages.length" class="category-body">
      <swiper class="category-swiper" :style="{ height: swiperHeight + 'px' }" :current="currentCategoryPage" @change="onCategoryPageChange">
        <swiper-item v-for="(page, pageIndex) in categoryPages" :key="pageIndex">
          <view class="category-grid">
            <view v-for="item in page" :key="`${item.source}-${item.id}`" :class="['category-item', { selected: isSelectedCategory(item) }]" @click="selectCategory(item)">
              <view class="category-icon"><category-icon :name="item.name" :type="form.transactionType" :icon-key="item.iconKey || ''" :size="52" :color="isSelectedCategory(item) ? themeStore.currentTheme.colors.primary : ''" /><image v-if="shouldShowImage(item)" class="category-image" :src="item.imageUrl" mode="aspectFill" @error="markImageLoadFailed(item)" /></view>
              <text class="category-name">{{ item.name }}</text>
            </view>
          </view>
        </swiper-item>
      </swiper>
      </view>
      <view v-else class="empty-category">
        <image v-if="mascots" class="empty-cat" :src="mascots.empty" mode="aspectFit" />
        <text>暂无可用{{ form.transactionType === 'EXPENSE' ? '支出' : '收入' }}分类</text>
      </view>
      <view v-if="categoryPages.length > 1" class="category-dots">
        <text v-for="(_, index) in categoryPages" :key="index" :class="{ 'active-dot': currentCategoryPage === index }" />
      </view>
    </view>

    <view v-if="noteKeyboardOpen" class="keyboard-mask" @touchmove.stop.prevent @click="dismissKeyboard" />
    <view class="entry-panel" :class="{ 'above-keyboard': noteKeyboardOpen }" :style="entryPanelStyle">
      <scroll-view v-if="recentNotesVisible" scroll-x class="recent-note-scroll" :show-scrollbar="false">
        <view class="recent-note-row">
          <view v-for="note in visibleRecentNotes" :key="note" :class="['recent-note-chip', { selected: form.note === note }]" role="button" :aria-label="`使用备注 ${note}`" @click.stop="applyRecentNote(note)">
            <text>{{ note }}</text>
          </view>
        </view>
      </scroll-view>
      <view class="note-bar" @click="openNoteInput">
        <view class="note-icon" aria-hidden="true"><u-icon name="edit-pen" size="16" /></view>
        <input v-model.trim="form.note" class="note-input" placeholder="点击输入备注…" maxlength="255" confirm-type="done" :focus="noteFocused" :adjust-position="false" :hold-keyboard="true" @focus="onNoteFocus" @blur="onNoteBlur" @confirm="dismissKeyboard" />
        <view class="amount-display">
          <text class="amount-currency">¥</text>
          <text class="amount-value">{{ displayAmount }}</text>
        </view>
      </view>
      <view v-show="!noteKeyboardOpen" class="keypad">
        <view v-for="key in keypadKeys" :key="key.label" :class="['key', key.className, { loading: key.action === 'submit' && submitting }]" @click="handleKey(key.action)">
          <image v-if="mascots && key.action === 'date' && isSelectedToday" class="key-paw" :src="mascots.milk" mode="aspectFit" />
          <view v-else-if="key.action === 'date'" :class="['key-icon-text', { 'date-picked': !isSelectedToday }]">
            <image v-if="mascots" class="key-paw" :src="mascots.milk" mode="aspectFit" />
            <u-icon v-else name="calendar" size="14" />
            <text>{{ dateKeyLabel }}</text>
          </view>
          <text v-else>{{ keyLabel(key) }}</text>
        </view>
      </view>
    </view>

    <view v-if="calendarVisible" class="calendar-mask" @click="closeCalendar">
      <view class="calendar-panel" @click.stop>
        <view class="calendar-handle" />
        <view class="calendar-topbar"><view class="calendar-title-wrap"><image v-if="mascots" class="calendar-paw" :src="mascots.calendar" mode="aspectFit" /><text class="calendar-title">选择日期</text></view><text class="calendar-current">{{ form.occurredOn }}</text></view>
        <view class="calendar-nav"><text class="nav-button" @click="previousMonth">‹</text><text class="calendar-heading">{{ calendarYear }}年{{ calendarMonth + 1 }}月</text><text class="nav-button" @click="nextMonth">›</text></view>
        <view class="weekdays"><text v-for="weekday in weekdays" :key="weekday">{{ weekday }}</text></view>
        <view class="calendar-grid"><view v-for="(cell, index) in calendarCells" :key="`${cell.day || 'blank'}-${index}`" :class="['calendar-day', { 'calendar-empty': !cell.day, selected: isSelectedDate(cell.day), today: isToday(cell.day) }]" @click="cell.day && selectDate(cell.day)">{{ cell.day || '' }}</view></view>
      </view>
    </view>

    <view v-if="saveVisible" class="calendar-mask" :style="templateMaskStyle" @click.self="closeSaveTemplate">
      <view class="calendar-panel save-panel">
        <view class="calendar-handle" />
        <text class="calendar-title">存为模板</text>
        <input v-model.trim="templateName" class="template-name" placeholder="模板名称，例如早餐" maxlength="32" :adjust-position="false" @focus="onTemplateFocus" @blur="onTemplateBlur" />
        <view class="remember-row" @click="rememberAmount = !rememberAmount">
          <text :class="['remember-box', { checked: rememberAmount }]">{{ rememberAmount ? '✓' : '' }}</text>
          <text>记住当前金额</text>
        </view>
        <text class="template-hint">不记金额时，下次仍手动输入</text>
        <view class="save-actions">
          <text @click="closeSaveTemplate">取消</text>
          <text class="save-confirm" @click="saveTemplate">{{ savingTemplate ? '保存中' : '保存' }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, reactive, ref, watch } from 'vue'
import { onLoad, onReady, onShow, onUnload } from '@dcloudio/uni-app'
import { appApi } from '../../api/app'
import { formatDate } from '../../utils/date'
import { showRequestError } from '../../utils/request'
import { themeStore } from '../../stores/theme'
import CategoryIcon from '../../category-icon/index.vue'

const pageInstance = getCurrentInstance()
const CATEGORY_PAGE_SIZE = 12
// 猫咪主题：mascots 存在即进入猫咪模式，各位置使用专属猫咪素材
const mascots = computed(() => themeStore.currentTheme.mascots || null)
const headerCat = computed(() => mascots.value?.smile || themeStore.currentTheme.mascot || '')
const categories = ref([])
const recent = ref({ expense: [], income: [] })
const recentNotes = ref([])
const noteFocused = ref(false)
const noteOpening = ref(false)
const noteKeyboardOpen = ref(false)
const templateFocused = ref(false)
const lockedPageHeight = ref(0)
const windowHeight = ref(0)
const templates = ref([])
const saveVisible = ref(false)
const templateName = ref('')
const rememberAmount = ref(false)
const savingTemplate = ref(false)
const currentCategoryPage = ref(0)
const swiperHeight = ref(estimateSwiperHeight())
const failedImageKeys = ref(new Set())
const editingId = ref(null)
const submitting = ref(false)
const calendarVisible = ref(false)
const calendarYear = ref(new Date().getFullYear())
const calendarMonth = ref(new Date().getMonth())
const amountExpression = ref('')
const keyboardHeight = ref(0)
let keyboardHandler = null
let noteBlurTimer = null
let softInputTimers = []
const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const form = reactive({ categoryId: null, categorySource: null, transactionType: 'EXPENSE', amount: '', occurredOn: formatDate(new Date()), note: '' })
const keypadKeys = [
  { label: '7', action: '7' }, { label: '8', action: '8' }, { label: '9', action: '9' }, { label: '今天', action: 'date', className: 'date-key' },
  { label: '4', action: '4' }, { label: '5', action: '5' }, { label: '6', action: '6' }, { label: '+', action: 'add', className: 'utility-key' },
  { label: '1', action: '1' }, { label: '2', action: '2' }, { label: '3', action: '3' }, { label: '−', action: 'subtract', className: 'utility-key' },
  { label: '.', action: '.' }, { label: '0', action: '0' }, { label: '⌫', action: 'delete', className: 'utility-key' }, { label: '完成', action: 'submit', className: 'submit-key' }
]
const filteredCategories = computed(() => {
  const items = categories.value.filter(item => item.transactionType === form.transactionType && (item.source !== 'SYSTEM' || item.status === 'ACTIVE'))
  const ranked = (form.transactionType === 'INCOME' ? recent.value.income : recent.value.expense) || []
  const rank = new Map(ranked.map((item, index) => [`${item.categorySource}:${item.categoryId}`, index]))
  return items.map((item, index) => ({ item, index })).sort((left, right) => {
    const leftRank = rank.has(`${left.item.source}:${left.item.id}`) ? rank.get(`${left.item.source}:${left.item.id}`) : Number.MAX_SAFE_INTEGER
    const rightRank = rank.has(`${right.item.source}:${right.item.id}`) ? rank.get(`${right.item.source}:${right.item.id}`) : Number.MAX_SAFE_INTEGER
    if (leftRank !== rightRank) return leftRank - rightRank
    return left.index - right.index
  }).map(entry => entry.item)
})
const categoryPages = computed(() => Array.from(
  { length: Math.ceil(filteredCategories.value.length / CATEGORY_PAGE_SIZE) },
  (_, index) => filteredCategories.value.slice(index * CATEGORY_PAGE_SIZE, (index * CATEGORY_PAGE_SIZE) + CATEGORY_PAGE_SIZE)
))
function categorySwiperHeight(rows) {
  try {
    const info = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    const width = info.windowWidth || 375
    const rpx = (value) => value * width / 750
    const count = Math.max(1, Math.min(3, rows))
    const rowBlock = rpx(152)
    const contentHeight = count * rowBlock + Math.max(0, count - 1) * rpx(28)
    if (count < 3) return Math.ceil(contentHeight)
    const windowHeight = info.windowHeight || info.screenHeight || 812
    const status = info.statusBarHeight || 0
    const safeBottom = info.safeAreaInsets?.bottom || 0
    const keyboard = rpx(10 + 64 + 6 + 108 * 4 + 12 * 3 + 8) + safeBottom
    const chrome = status + rpx(8 + 76 + 70 + 88 + 36)
    const available = windowHeight - chrome - keyboard
    return Math.ceil(Math.max(contentHeight, available))
  } catch {
    return 200
  }
}
function estimateSwiperHeight() {
  return categorySwiperHeight(3)
}
function updateCategorySwiperHeight() {
  const page = categoryPages.value[currentCategoryPage.value] || []
  const rows = Math.max(1, Math.ceil(page.length / 4) || 1)
  nextTick(() => {
    const query = uni.createSelectorQuery()
    if (pageInstance?.proxy) query.in(pageInstance.proxy)
    query.select('.category-section').boundingClientRect()
    query.select('.category-tools').boundingClientRect()
    query.select('.category-dots').boundingClientRect()
    query.exec((rects) => {
      const section = rects?.[0]
      const tools = rects?.[1]
      const dots = rects?.[2]
      let padding = 0
      try {
        const info = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
        const rpx = (value) => value * (info.windowWidth || 375) / 750
        padding = rpx(20)
      } catch { /* 量不到时用估算高度 */ }
      const measured = Math.floor((section?.height || 0) - (tools?.height || 0) - (dots?.height || 0) - padding)
      const area = measured > 80 ? measured : categorySwiperHeight(rows)
      swiperHeight.value = area
    })
  })
}
const displayAmount = computed(() => amountExpression.value || '0.00')
const isSelectedToday = computed(() => form.occurredOn === formatDate(new Date()))
const dateKeyLabel = computed(() => {
  if (isSelectedToday.value || !form.occurredOn) return '今天'
  const year = Number(form.occurredOn.slice(0, 4))
  const month = Number(form.occurredOn.slice(5, 7))
  const day = Number(form.occurredOn.slice(8, 10))
  if (year === new Date().getFullYear()) return `${month}月${day}日`
  return `${String(year).slice(2)}/${month}/${day}`
})
const pageStyle = computed(() => {
  const style = { ...themeStore.cssVariables }
  if (lockedPageHeight.value) {
    style.height = `${lockedPageHeight.value}px`
    style.minHeight = `${lockedPageHeight.value}px`
  }
  return style
})
const keyboardLift = computed(() => {
  if (keyboardHeight.value <= 0) return 0
  // webview 若已经被键盘压短，底部已经贴着键盘，再按键盘高度上移会把备注条顶到屏幕顶端
  if (lockedPageHeight.value && windowHeight.value && windowHeight.value < lockedPageHeight.value - 48) return 0
  return keyboardHeight.value
})
const entryPanelStyle = computed(() => noteKeyboardOpen.value && keyboardLift.value > 0 ? { bottom: `${keyboardLift.value}px` } : {})
const templateMaskStyle = computed(() => templateFocused.value && keyboardLift.value > 0 ? { paddingBottom: `${keyboardLift.value}px` } : undefined)
const visibleRecentNotes = computed(() => {
  const seen = new Set()
  const notes = []
  const categorySelected = Boolean(form.categoryId && form.categorySource)
  for (const item of recentNotes.value) {
    if (item.transactionType !== form.transactionType) continue
    if (categorySelected && (Number(item.categoryId) !== Number(form.categoryId) || item.categorySource !== form.categorySource)) continue
    const text = String(item.note || '').trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    notes.push(text)
    if (notes.length >= 12) break
  }
  return notes
})
const recentNotesVisible = computed(() => noteKeyboardOpen.value && visibleRecentNotes.value.length > 0)
const calendarCells = computed(() => {
  const firstWeekday = (new Date(calendarYear.value, calendarMonth.value, 1).getDay() + 6) % 7
  const daysInMonth = new Date(calendarYear.value, calendarMonth.value + 1, 0).getDate()
  return [...Array.from({ length: firstWeekday }, () => ({})), ...Array.from({ length: daysInMonth }, (_, index) => ({ day: index + 1 }))]
})

function keyLabel(key) {
  if (key.action !== 'submit') return key.label
  if (submitting.value) return '保存中'
  if (mascots.value) return '保存喵'
  return editingId.value ? '保存修改' : '完成'
}

onLoad((options) => {
  lockedPageHeight.value = readWindowHeight()
  windowHeight.value = lockedPageHeight.value
  lockSoftInput()
  load(options)
})
onReady(() => {
  lockSoftInput()
  updateCategorySwiperHeight()
})
watch(() => {
  const page = categoryPages.value[currentCategoryPage.value] || []
  return [page.length, currentCategoryPage.value]
}, updateCategorySwiperHeight)
// uni.onKeyboardHeightChange 无返回值，必须保存 handler 引用并在 onUnload 中显式 off，否则重复进入页面会叠加监听
if (typeof uni.onKeyboardHeightChange === 'function') {
  keyboardHandler = ({ height }) => {
    const next = Math.max(0, Number(height) || 0)
    const forNote = noteFocused.value || noteOpening.value || noteKeyboardOpen.value
    const forTemplate = templateFocused.value
    if (next > 0 && !forNote && !forTemplate) return
    keyboardHeight.value = next
    if (next > 0 && forNote && !forTemplate) noteKeyboardOpen.value = true
    syncWindowHeight()
    // 弹起过程中不改 softinputMode，避免把正在显示的键盘打断；只把被顶上去的滚动拉回来
    if (next > 0) resetPageScroll()
    else {
      closeNoteKeyboard()
      scheduleSoftInputLock()
    }
  }
  uni.onKeyboardHeightChange(keyboardHandler)
}
// 键盘"收起高度=0"事件偶尔丢失，回到本页时强制归零，防止蒙层与输入面板悬浮错位
onShow(() => {
  closeNoteKeyboard()
  templateFocused.value = false
  lockSoftInput()
  updateCategorySwiperHeight()
})
if (typeof uni.onWindowResize === 'function') uni.onWindowResize(onWindowResize)
onUnload(() => {
  if (keyboardHandler && typeof uni.offKeyboardHeightChange === 'function') uni.offKeyboardHeightChange(keyboardHandler)
  if (typeof uni.offWindowResize === 'function') uni.offWindowResize(onWindowResize)
  if (noteBlurTimer) clearTimeout(noteBlurTimer)
  softInputTimers.forEach((timer) => clearTimeout(timer))
})
function readWindowHeight() {
  try {
    const info = typeof uni.getWindowInfo === 'function' ? uni.getWindowInfo() : uni.getSystemInfoSync()
    return info.windowHeight || info.screenHeight || 0
  } catch {
    return 0
  }
}
function syncWindowHeight() {
  const next = readWindowHeight()
  if (next) windowHeight.value = next
}
function resetPageScroll() {
  try {
    if (typeof document === 'undefined') return
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  } catch { /* 非 H5 运行时没有 document */ }
}
// 默认软键盘模式会压缩或上推 webview。再叠加备注条的 bottom 偏移，备注条会被顶到页面顶部，分类区跟着塌掉。
// 输入框 blur 约 300ms 后，运行时还会把模式强制改回 adjustResize，所以收起后要再锁回 nothing。
function lockSoftInput() {
  // #ifdef APP-PLUS
  try { plus.webview.currentWebview().setStyle({ softinputMode: 'nothing' }) } catch { /* 页面尚未创建时忽略 */ }
  // #endif
  resetPageScroll()
}
function scheduleSoftInputLock() {
  softInputTimers.forEach((timer) => clearTimeout(timer))
  // 晚于运行时 blur 后 300ms 的 adjustResize 回写
  softInputTimers = [400].map((delay) => setTimeout(() => {
    if (noteFocused.value || noteOpening.value || templateFocused.value || keyboardHeight.value > 0) return
    lockSoftInput()
  }, delay))
}
function onWindowResize() {
  syncWindowHeight()
  if (noteKeyboardOpen.value || noteOpening.value || keyboardHeight.value > 0 || templateFocused.value) {
    resetPageScroll()
    return
  }
  if (lockedPageHeight.value && windowHeight.value && windowHeight.value < lockedPageHeight.value - 48) {
    resetPageScroll()
    return
  }
  updateCategorySwiperHeight()
}
function closeNoteKeyboard() {
  keyboardHeight.value = 0
  noteKeyboardOpen.value = false
  noteOpening.value = false
  noteFocused.value = false
  resetPageScroll()
}
function goBack() { uni.navigateBack({ delta: 1, fail: () => uni.switchTab({ url: '/pages/ledger/index' }) }) }
function dismissKeyboard() {
  noteFocused.value = false
  noteOpening.value = false
  if (typeof uni.hideKeyboard === 'function') uni.hideKeyboard()
}
function onNoteFocus() {
  if (noteBlurTimer) clearTimeout(noteBlurTimer)
  softInputTimers.forEach((timer) => clearTimeout(timer))
  noteOpening.value = true
  noteFocused.value = true
  if (keyboardHeight.value > 0) noteKeyboardOpen.value = true
}
function onNoteBlur() {
  if (noteBlurTimer) clearTimeout(noteBlurTimer)
  // 点最近备注会先 blur。留一点时间让点击落到备注上；没有重新聚焦就收起遮罩，避免高度事件丢失时蒙层卡住。
  noteBlurTimer = setTimeout(() => {
    if (noteFocused.value || noteOpening.value) return
    noteKeyboardOpen.value = false
    if (!templateFocused.value) keyboardHeight.value = 0
    resetPageScroll()
  }, 280)
  scheduleSoftInputLock()
}
function openNoteInput() {
  noteOpening.value = true
  noteFocused.value = false
  nextTick(() => { noteFocused.value = true })
}
function onTemplateFocus() { templateFocused.value = true }
function onTemplateBlur() {
  templateFocused.value = false
  setTimeout(() => {
    if (!templateFocused.value && !noteFocused.value && !noteOpening.value) keyboardHeight.value = 0
  }, 280)
  scheduleSoftInputLock()
}
function applyRecentNote(note) {
  if (noteBlurTimer) clearTimeout(noteBlurTimer)
  softInputTimers.forEach((timer) => clearTimeout(timer))
  form.note = form.note === note ? '' : note
  noteOpening.value = true
  noteKeyboardOpen.value = true
  noteFocused.value = false
  nextTick(() => { noteFocused.value = true })
}
function normalizeRecentNotes(data) {
  if (!Array.isArray(data)) return []
  return data.map(item => ({
    note: String(item?.note || '').trim(),
    transactionType: item?.transactionType,
    categorySource: item?.categorySource,
    categoryId: Number(item?.categoryId)
  })).filter(item => item.note && item.categoryId)
}
async function fetchRecentNotes() {
  try {
    const data = await appApi.listRecentNotes()
    if (Array.isArray(data)) return normalizeRecentNotes(data)
  } catch { /* 旧版本后端没有该接口时，从最近流水里整理 */ }
  const end = new Date()
  const start = new Date()
  start.setMonth(start.getMonth() - 6)
  try {
    const page = await appApi.listTransactions({ startDate: formatDate(start), endDate: formatDate(end), limit: 50 })
    return normalizeRecentNotes((page?.items || []).map(item => ({
      note: item.note,
      transactionType: item.transactionType,
      categorySource: item.categorySource,
      categoryId: item.categorySource === 'SYSTEM' ? item.systemCategoryId : item.categoryId
    })))
  } catch {
    return []
  }
}
async function load(options = {}) {
  const id = Number(options.id)
  const validId = Number.isInteger(id) && id > 0
  try {
    const [categoryData, transaction, recentData, templateData, noteData] = await Promise.all([
      appApi.listCategories(),
      validId ? appApi.getTransaction(id) : Promise.resolve(null),
      appApi.listRecentCategories().catch(() => ({ expense: [], income: [] })),
      appApi.listTransactionTemplates().catch(() => []),
      fetchRecentNotes()
    ])
    categories.value = categoryData
    recent.value = recentData || { expense: [], income: [] }
    templates.value = templateData || []
    recentNotes.value = noteData || []
    failedImageKeys.value = new Set()
    currentCategoryPage.value = 0
    updateCategorySwiperHeight()
    if (!transaction) return
    editingId.value = id
    Object.assign(form, {
      categoryId: transaction.categorySource === 'SYSTEM' ? transaction.systemCategoryId : transaction.categoryId,
      categorySource: transaction.categorySource,
      transactionType: transaction.transactionType,
      occurredOn: transaction.occurredOn,
      note: transaction.note || ''
    })
    amountExpression.value = Number(transaction.amount).toFixed(2)
    const selectedIndex = filteredCategories.value.findIndex(item => isSelectedCategory(item))
    currentCategoryPage.value = selectedIndex >= 0 ? Math.floor(selectedIndex / CATEGORY_PAGE_SIZE) : 0
  } catch (error) { showRequestError(error) }
}
function selectType(type) {
  form.transactionType = type
  form.categoryId = null
  form.categorySource = null
  currentCategoryPage.value = 0
}
function onCategoryPageChange(event) { currentCategoryPage.value = event.detail.current }
function selectCategory(item) { form.categoryId = item.id; form.categorySource = item.source }
function templateLabel(tpl) {
  if (tpl.amount === null || tpl.amount === undefined || tpl.amount === '') return tpl.name
  return `${tpl.name} ¥${Number(tpl.amount).toFixed(2)}`
}
function applyTemplate(tpl) {
  form.transactionType = tpl.transactionType
  form.note = tpl.note || ''
  if (tpl.categoryAvailable) {
    form.categoryId = tpl.categoryId
    form.categorySource = tpl.categorySource
  } else {
    form.categoryId = null
    form.categorySource = null
    uni.showToast({ title: '分类已停用，请重新选择', icon: 'none' })
  }
  if (tpl.amount !== null && tpl.amount !== undefined && tpl.amount !== '') amountExpression.value = Number(tpl.amount).toFixed(2)
  const index = filteredCategories.value.findIndex(item => isSelectedCategory(item))
  currentCategoryPage.value = index >= 0 ? Math.floor(index / CATEGORY_PAGE_SIZE) : 0
}
function openSaveTemplate() {
  if (!form.categoryId || !form.categorySource) return uni.showToast({ title: '请先选择分类', icon: 'none' })
  templateName.value = ''
  rememberAmount.value = false
  saveVisible.value = true
}
function closeSaveTemplate() { saveVisible.value = false }
async function saveTemplate() {
  if (savingTemplate.value) return
  const name = templateName.value.trim()
  if (!name) return uni.showToast({ title: '请填写模板名称', icon: 'none' })
  let amount = null
  if (rememberAmount.value) {
    const calculatedAmount = evaluateExpression(amountExpression.value)
    if (calculatedAmount === null || calculatedAmount <= 0) return uni.showToast({ title: '请先输入金额', icon: 'none' })
    amount = calculatedAmount.toFixed(2)
  }
  savingTemplate.value = true
  try {
    await appApi.createTransactionTemplate({
      name,
      transactionType: form.transactionType,
      categorySource: form.categorySource,
      categoryId: form.categoryId,
      note: form.note || null,
      amount
    })
    templates.value = await appApi.listTransactionTemplates()
    saveVisible.value = false
    uni.showToast({ title: '已保存模板', icon: 'success' })
  } catch (error) { showRequestError(error) } finally { savingTemplate.value = false }
}
function removeTemplate(tpl) {
  uni.showModal({
    title: '删除模板',
    content: `删除「${tpl.name}」？`,
    success: async ({ confirm }) => {
      if (!confirm) return
      try {
        await appApi.deleteTransactionTemplate(tpl.id)
        templates.value = templates.value.filter(item => item.id !== tpl.id)
        uni.showToast({ title: '已删除', icon: 'success' })
      } catch (error) { showRequestError(error) }
    }
  })
}
function refreshRecent() {
  appApi.listRecentCategories().then((data) => { if (data) recent.value = data }).catch(() => {})
  fetchRecentNotes().then((data) => { recentNotes.value = data }).catch(() => {})
}
function rememberRecentNote() {
  const text = (form.note || '').trim()
  if (!text || !form.categoryId || !form.categorySource) return
  const entry = { note: text, transactionType: form.transactionType, categorySource: form.categorySource, categoryId: Number(form.categoryId) }
  recentNotes.value = [entry, ...recentNotes.value.filter(item => !(item.note === text && item.transactionType === entry.transactionType && item.categorySource === entry.categorySource && Number(item.categoryId) === entry.categoryId))]
}
function isSelectedCategory(item) { return item.id === form.categoryId && item.source === form.categorySource }
function categoryKey(item) { return `${item.source}-${item.id}` }
function shouldShowImage(item) { return Boolean(item.imageUrl) && !failedImageKeys.value.has(categoryKey(item)) }
function markImageLoadFailed(item) { failedImageKeys.value = new Set([...failedImageKeys.value, categoryKey(item)]) }

function evaluateExpression(expression) {
  if (!/^\d+(?:\.\d{1,2})?(?:[+-]\d+(?:\.\d{1,2})?)*$/.test(expression)) return null
  const terms = expression.match(/[+-]?\d+(?:\.\d{1,2})?/g)
  if (!terms) return null
  const amount = terms.reduce((total, term) => total + Number(term), 0)
  return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : null
}
function appendNumber(value) {
  const currentPart = amountExpression.value.split(/[+-]/).pop()
  if (value === '.' && currentPart.includes('.')) return
  if (currentPart.includes('.') && currentPart.split('.')[1].length >= 2) return
  amountExpression.value = value === '.' && !currentPart ? `${amountExpression.value}0.` : `${amountExpression.value}${value}`
}
function appendOperator(operator) {
  if (!amountExpression.value) return
  if (/[+-]$/.test(amountExpression.value)) {
    amountExpression.value = `${amountExpression.value.slice(0, -1)}${operator}`
    return
  }
  const calculatedAmount = evaluateExpression(amountExpression.value)
  const baseAmount = calculatedAmount === null ? amountExpression.value : (Number.isInteger(calculatedAmount) ? String(calculatedAmount) : calculatedAmount.toFixed(2))
  amountExpression.value = `${baseAmount}${operator}`
}
function handleKey(action) {
  if (action === 'date') return openCalendar()
  if (action === 'delete') { amountExpression.value = amountExpression.value.slice(0, -1); return }
  if (action === 'add') return appendOperator('+')
  if (action === 'subtract') return appendOperator('-')
  if (action === 'submit') return submit()
  appendNumber(action)
}
function dateParts(value) { return { year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) - 1, day: Number(value.slice(8, 10)) } }
function openCalendar() { const date = dateParts(form.occurredOn); calendarYear.value = date.year; calendarMonth.value = date.month; calendarVisible.value = true }
function closeCalendar() { calendarVisible.value = false }
function previousMonth() { const date = new Date(calendarYear.value, calendarMonth.value - 1, 1); calendarYear.value = date.getFullYear(); calendarMonth.value = date.getMonth() }
function nextMonth() { const date = new Date(calendarYear.value, calendarMonth.value + 1, 1); calendarYear.value = date.getFullYear(); calendarMonth.value = date.getMonth() }
function selectDate(day) { form.occurredOn = formatDate(new Date(calendarYear.value, calendarMonth.value, day)); calendarVisible.value = false }
function isSelectedDate(day) { return Boolean(day) && form.occurredOn === formatDate(new Date(calendarYear.value, calendarMonth.value, day)) }
function isToday(day) { return Boolean(day) && formatDate(new Date()) === formatDate(new Date(calendarYear.value, calendarMonth.value, day)) }
async function submit() {
  if (!form.categoryId || !form.categorySource) return uni.showToast({ title: '请选择分类', icon: 'none' })
  if (!form.occurredOn) return uni.showToast({ title: '请选择日期', icon: 'none' })
  const calculatedAmount = evaluateExpression(amountExpression.value)
  if (calculatedAmount === null || calculatedAmount <= 0) return uni.showToast({ title: '请输入正确金额', icon: 'none' })
  form.amount = calculatedAmount.toFixed(2)
  submitting.value = true
  try {
    const payload = { ...form, amount: form.amount, note: form.note || null }
    if (editingId.value) await appApi.updateTransaction(editingId.value, payload)
    else await appApi.createTransaction(payload)
    uni.$emit('ledger:invalidate')
    rememberRecentNote()
    refreshRecent()
    uni.showToast({ title: editingId.value ? '已更新' : '已保存', icon: 'success' })
    // 编辑完成后自动返回；新建保存后留在本页并清空金额备注，支持连续记账，由用户手动返回
    if (editingId.value) setTimeout(() => uni.navigateBack(), 450)
    else { amountExpression.value = ''; form.note = '' }
  } catch (error) { showRequestError(error) } finally { submitting.value = false }
}
</script>

<style scoped>
.page { display: flex; flex-direction: column; height: 100vh; min-height: 100vh; overflow: hidden; padding-top: calc(max(var(--status-bar-height, 0px), env(safe-area-inset-top, 0px)) + 12rpx); padding-bottom: 0; background: var(--theme-page-bg); box-sizing: border-box; }

/* 顶部：返回 + 标题 + 主题形象 */
.book-header { display: flex; align-items: center; margin: 0 24rpx 12rpx; padding: 16rpx 24rpx; border-radius: var(--theme-radius-card); background: var(--theme-surface); box-shadow: var(--elev-2); border: 1rpx solid var(--theme-border); }
.back-button { position: relative; display: flex; align-items: center; justify-content: center; width: 64rpx; height: 64rpx; flex: 0 0 64rpx; border-radius: 20rpx; background: var(--theme-primary-soft); transition: transform .15s ease, opacity .15s ease; }
.back-button::before { width: 16rpx; height: 16rpx; margin-left: 6rpx; border-bottom: 4rpx solid var(--theme-primary); border-left: 4rpx solid var(--theme-primary); content: ''; transform: rotate(45deg); }
.back-button:active { transform: scale(.94); opacity: .85; }
.book-title { display: flex; flex: 1; flex-direction: column; align-items: flex-end; color: var(--theme-text); font-size: var(--font-md); font-weight: 700; }
.book-subtitle { margin-top: 5rpx; color: var(--theme-text-muted); font-size: var(--font-caption); font-weight: 400; }
.book-icon { display: flex; align-items: center; justify-content: center; width: 48rpx; height: 48rpx; margin-left: 15rpx; color: var(--theme-primary); }
.book-icon-image { width: 64rpx; height: 64rpx; margin-left: 12rpx; }

/* 支出/收入：胶囊分段切换，白色滑块跟随 */
.type-switch { position: relative; display: flex; margin: 0 24rpx 12rpx; padding: 6rpx; border-radius: 999rpx; background: var(--theme-page-bg); border: 1rpx solid var(--theme-border); }
.type-indicator { position: absolute; top: 6rpx; bottom: 6rpx; left: 6rpx; width: calc(50% - 6rpx); border-radius: 999rpx; background: var(--theme-surface); box-shadow: var(--elev-1); transition: transform .2s ease; }
.type-indicator.indicator-right { transform: translateX(100%); }
.type { position: relative; z-index: 1; flex: 1; padding: 14rpx 0; color: var(--theme-text-secondary); font-size: var(--font-md); text-align: center; transition: color .2s ease; }
.type.active { color: var(--theme-primary); font-weight: 600; }
.type:active { opacity: .7; }

/* 分类卡片占住中间剩余高度，图标从顶部往下排 */
.category-section { display: flex; flex: 1; flex-direction: column; min-height: 0; margin: 0 24rpx 12rpx; padding: 12rpx 20rpx 8rpx; overflow: hidden; border-radius: var(--theme-radius-card); background: var(--theme-surface); box-shadow: var(--elev-2); border: 1rpx solid var(--theme-border); }
.category-tools { flex: 0 0 auto; overflow: hidden; padding-bottom: 16rpx; }
.template-scroll { width: 100%; white-space: nowrap; }
.template-row { display: inline-flex; gap: 12rpx; padding: 16rpx 12rpx 12rpx 34rpx; }
.template-chip { display: inline-flex; align-items: center; max-width: 280rpx; padding: 10rpx 22rpx; border-radius: 16rpx; color: var(--theme-primary); background: var(--theme-primary-soft); font-size: var(--font-caption); }
.template-chip text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.save-chip { padding: 18rpx 40rpx; color: var(--theme-text-secondary); background: var(--theme-page-bg); font-size: 30rpx; }
.template-hint { display: block; margin: 8rpx 0 4rpx; color: var(--theme-text-muted); font-size: 20rpx; }
.category-tools .template-hint { margin-left: 34rpx; }
.category-body { flex: 1; min-height: 0; overflow: hidden; }
.category-swiper { width: 100%; }
.template-name { height: 80rpx; margin-top: 24rpx; padding: 0 24rpx; border-radius: 16rpx; background: var(--theme-page-bg); color: var(--theme-text-strong); font-size: var(--font-body); box-sizing: border-box; }
.remember-row { display: flex; align-items: center; gap: 12rpx; margin-top: 22rpx; color: var(--theme-text); font-size: var(--font-body); }
.remember-box { display: flex; align-items: center; justify-content: center; width: 36rpx; height: 36rpx; border: 2rpx solid var(--theme-border); border-radius: 8rpx; color: var(--theme-on-primary); font-size: 24rpx; }
.remember-box.checked { border-color: var(--theme-primary); background: var(--theme-primary); }
.save-actions { display: flex; gap: 16rpx; margin-top: 28rpx; }
.save-actions text { flex: 1; padding: 20rpx 0; border-radius: 999rpx; background: var(--theme-page-bg); color: var(--theme-text-secondary); font-size: var(--font-body); text-align: center; }
.save-confirm { color: var(--theme-on-primary) !important; background: var(--theme-primary) !important; }
.category-grid { display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: max-content; align-content: start; justify-items: center; row-gap: 28rpx; column-gap: 12rpx; padding: 28rpx 12rpx 16rpx; box-sizing: border-box; }
.category-item { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; height: auto; min-width: 0; padding: 0; }
.category-icon { position: relative; display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 112rpx; height: 112rpx; overflow: hidden; border: 2rpx solid var(--theme-border); border-radius: 28rpx; background: var(--theme-surface); box-sizing: border-box; transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease; }
.category-image { position: absolute; inset: 0; width: 100%; height: 100%; }
.category-name { width: 100%; flex-shrink: 0; margin-top: 10rpx; overflow: hidden; color: var(--theme-text-secondary); font-size: var(--font-caption); line-height: 1.2; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.category-item.selected .category-icon { border: 4rpx solid var(--theme-primary); box-shadow: 0 6rpx 14rpx var(--theme-primary-shadow); transform: scale(1.04); }
.category-item.selected .category-name { color: var(--theme-primary); font-weight: 600; }
.category-item:active .category-icon { transform: scale(.94); }
.empty-category { display: flex; flex-direction: column; align-items: center; justify-content: center; padding-top: 120rpx; color: var(--theme-text-muted); font-size: var(--font-body); text-align: center; }
.empty-cat { width: 140rpx; height: 140rpx; margin-bottom: 10rpx; }
.keyboard-mask { position: fixed; z-index: 19; top: 0; right: 0; bottom: 0; left: 0; background: rgba(15, 23, 42, .45); }
.category-dots { display: flex; flex: 0 0 auto; justify-content: center; gap: 12rpx; margin: 8rpx 0 4rpx; }
.category-dots text { display: block; width: 11rpx; height: 11rpx; border-radius: 50%; background: var(--theme-border); }
.category-dots .active-dot { width: 14rpx; height: 14rpx; margin-top: -2rpx; background: var(--theme-primary); }

/* 键盘整条贴在底部、左右铺满。点备注时再浮到系统键盘上方 */
.entry-panel { position: relative; display: flex; flex: 0 0 auto; flex-direction: column; z-index: 20; margin-top: auto; padding: 10rpx 24rpx calc(8rpx + env(safe-area-inset-bottom)); border-radius: 0; background: var(--theme-surface); box-sizing: border-box; }
.entry-panel.above-keyboard { position: fixed; right: 0; bottom: 0; left: 0; flex: none; padding-bottom: 16rpx; }
.recent-note-scroll { width: 100%; height: 68rpx; margin-bottom: 8rpx; white-space: nowrap; }
.recent-note-row { display: inline-flex; align-items: center; height: 68rpx; gap: 12rpx; padding-right: 8rpx; }
.recent-note-chip { display: inline-flex; align-items: center; max-width: 280rpx; height: 56rpx; padding: 0 22rpx; border: 2rpx solid var(--theme-border); border-radius: 999rpx; background: var(--theme-surface); box-sizing: border-box; }
.recent-note-chip text { overflow: hidden; color: var(--theme-text); font-size: 28rpx; line-height: 1.2; text-overflow: ellipsis; white-space: nowrap; }
.recent-note-chip.selected { border-color: var(--theme-primary); background: var(--theme-primary-soft); }
.recent-note-chip.selected text { color: var(--theme-primary); font-weight: 600; }
.recent-note-chip:active { opacity: .7; }
.note-bar { display: flex; align-items: center; gap: 12rpx; min-width: 0; height: 64rpx; padding: 0 8rpx; border-radius: 0; background: transparent; box-sizing: border-box; }
.note-icon { display: flex; flex: 0 0 auto; align-items: center; justify-content: center; width: 40rpx; color: var(--theme-text-muted); }
.note-input { flex: 1; min-width: 0; height: 64rpx; padding: 0; border: 0; color: var(--theme-text-strong); background: transparent; font-size: var(--font-body); }
.amount-display { display: flex; align-items: baseline; justify-content: flex-end; flex-shrink: 0; gap: 6rpx; max-width: 280rpx; padding: 0 8rpx; color: var(--theme-text); }
.amount-currency { color: var(--theme-text-muted); font-size: 30rpx; font-weight: 500; }
.amount-value { overflow: hidden; font-size: 44rpx; font-weight: 700; font-variant-numeric: tabular-nums; text-overflow: ellipsis; white-space: nowrap; }
.keypad { display: grid; width: 100%; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(4, 108rpx); gap: 12rpx; margin-top: 6rpx; }
.key { display: flex; align-items: center; justify-content: center; width: 100%; height: 108rpx; min-width: 0; border-radius: 22rpx; color: var(--theme-text-strong); background: var(--theme-page-bg); font-size: 40rpx; font-weight: 600; transition: transform .12s ease, background-color .12s ease, opacity .12s ease; }
.key:active { transform: scale(.95); background: var(--theme-primary-soft); }
.key.loading { opacity: .6; pointer-events: none; }
.date-key, .utility-key { color: var(--theme-primary); background: var(--theme-primary-soft); }
.date-key { font-size: var(--font-caption); }
.date-key .date-picked { flex-direction: column; gap: 0; }
.date-key .date-picked .key-paw { width: 28rpx; height: 28rpx; }
.date-key .date-picked text { font-size: 20rpx; font-weight: 600; line-height: 1.15; }
.utility-key { font-size: 40rpx; font-weight: 500; }
.submit-key { color: var(--theme-on-primary); background: linear-gradient(150deg, var(--theme-primary), var(--theme-primary-end)); font-size: var(--font-md); font-weight: 600; box-shadow: 0 8rpx 20rpx var(--theme-primary-shadow); }
.key-icon-text { display: flex; align-items: center; gap: 8rpx; }
.key-paw { width: 38rpx; height: 38rpx; opacity: .9; }

/* 日期弹层 */
.calendar-mask { position: fixed; z-index: 1000; top: 0; right: 0; bottom: 0; left: 0; display: flex; align-items: flex-end; background: rgba(0, 0, 0, .5); overscroll-behavior: contain; }
.calendar-panel { width: 100%; padding: 18rpx 40rpx calc(40rpx + env(safe-area-inset-bottom)); border-radius: 36rpx 36rpx 0 0; background: var(--theme-surface); box-shadow: var(--elev-3); box-sizing: border-box; }
.calendar-handle { width: 72rpx; height: 8rpx; margin: 0 auto 24rpx; border-radius: 999rpx; background: var(--theme-border); }
.calendar-title-wrap { display: flex; align-items: center; }
.calendar-paw { width: 40rpx; height: 40rpx; margin-right: 12rpx; }
.calendar-topbar { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 24rpx; }
.calendar-title { color: var(--theme-text); font-size: var(--font-title); font-weight: 700; }
.calendar-current { color: var(--theme-text-muted); font-size: var(--font-caption); }
.calendar-nav { display: flex; align-items: center; justify-content: space-between; margin-bottom: 26rpx; }
.nav-button { width: 70rpx; color: var(--theme-text); font-size: 64rpx; line-height: 1; text-align: center; }
.calendar-heading { color: var(--theme-text); font-size: 32rpx; font-weight: 700; }
.weekdays, .calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); }
.weekdays { margin-bottom: 12rpx; }
.weekdays text { color: var(--theme-text-muted); font-size: var(--font-caption); text-align: center; }
.calendar-grid { grid-auto-rows: 86rpx; }
.calendar-day { display: flex; align-items: center; justify-content: center; height: 74rpx; min-height: 0; margin: 5rpx; border-radius: 50%; color: var(--theme-text-strong); font-size: var(--font-body); }
.calendar-day.calendar-empty { pointer-events: none; }
.calendar-day.today { color: var(--theme-primary); font-weight: 700; }
.calendar-day.selected { color: var(--theme-on-primary); background: var(--theme-primary); box-shadow: 0 6rpx 14rpx var(--theme-primary-shadow); }
.calendar-day.selected.today { color: var(--theme-on-primary); }
.nav-button:active, .calendar-day:active { opacity: .7; }
</style>
