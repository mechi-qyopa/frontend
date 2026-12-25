import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as vue from 'vue'

// Run the page setup with native keyboard events controlled by the test.
const source = readFileSync(new URL('../src/pages/ledger/transaction-form.vue', import.meta.url), 'utf8')
const script = source.split('<script setup>')[1].split('</script>')[0].replace(/^import .*$/gm, '')
function page(t, appApi = {}) {
  const uni = {
    onKeyboardHeightChange(fn) { this.keyboard = fn },
    showToast() {}
  }
  const noop = () => {}
  const deps = { uni, appApi, formatDate: noop, onShow: noop, onReady: noop, onLoad: noop,
    onUnload(fn) { t.after(fn) }, showRequestError: assert.fail,
    computed: vue.computed, ref: vue.ref, reactive: vue.reactive, getCurrentInstance: noop,
    nextTick: vue.nextTick, watch: noop }
  return new Function(...Object.keys(deps), script + `
    return { uni, form, noteFocused, noteKeyboardOpen, onNoteFocus, onNoteBlur, applyRecentNote,
      openNoteInput, applyTemplate, amountExpression, onTemplateFocus, onTemplateBlur,
      templateMaskStyle, saveVisible, saveTemplate, templates, templateName }
  `)(...Object.values(deps))
}

test('choosing and clearing recent notes keeps focus throughout', async t => {
  const p = page(t)
  p.onNoteFocus()
  p.uni.keyboard({ height: 320 })
  const changes = []
  t.after(vue.watch(p.noteFocused, v => changes.push(v), { flush: 'sync' }))
  for (const note of ['早餐', '午餐', '午餐']) {
    p.applyRecentNote(note)
    await vue.nextTick()
  }
  assert.equal(p.form.note, '')
  assert.deepEqual(changes, [])
})

test('blur releases the overlay even if keyboard height zero is lost', async t => {
  const p = page(t)
  p.onNoteFocus()
  p.uni.keyboard({ height: 320 })
  p.onNoteBlur()
  await new Promise(resolve => setTimeout(resolve, 310))
  assert.equal(p.noteKeyboardOpen.value, false)
})

test('template controls stay in place between blur and click', t => {
  const p = page(t)
  p.saveVisible.value = true
  p.onTemplateFocus()
  p.uni.keyboard({ height: 320 })
  p.onTemplateBlur()
  assert.equal(p.templateMaskStyle.value?.paddingBottom, '320px')
})

test('saving uses the created template without depending on a second request', async t => {
  const saved = { id: 7, name: '早餐' }
  const p = page(t, { createTransactionTemplate: async () => saved })
  p.saveVisible.value = true
  p.templateName.value = saved.name
  await p.saveTemplate()
  assert.deepEqual(p.templates.value, [saved])
  assert.equal(p.saveVisible.value, false)
})

test('switching to a template without an amount drops the previous template price', t => {
  const p = page(t)
  const tpl = { transactionType: 'EXPENSE', categoryAvailable: true, categorySource: 'SYSTEM', categoryId: 1 }
  p.applyTemplate({ ...tpl, amount: 25 })
  assert.equal(p.amountExpression.value, '25.00')
  p.applyTemplate({ ...tpl, amount: null })
  assert.equal(p.amountExpression.value, '')
})
