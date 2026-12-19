import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { getCredits, setCredits, useCredit, canStorePackage, getLastPackageSession, grantPackageCredits, creditWasRefunded, refundPendingCredits, settleCreditPending } from '../../lib/packages'
import { readDraft, writeDraft, purgeOldDrafts, clearDrafts, hasDrafts } from '../../lib/drafts'

const storage = new Map<string,string>()
let full = false
let blocked = false
const slug = 'fullmakt-bankapp-tillgang'
function deny() { if (blocked) throw new DOMException('Blockerad','SecurityError') }
const st = {
  get length() { deny(); return storage.size },
  key(i: number) { deny(); return Array.from(storage.keys())[i] ?? null },
  getItem(key: string) { deny(); return storage.get(key) ?? null },
  setItem(key: string, value: string) {
    deny()
    if (full) throw new DOMException('Full','QuotaExceededError')
    storage.set(key,value)
  },
  removeItem(key: string) { deny(); storage.delete(key) },
}
beforeEach(() => {
  blocked = full = false
  storage.clear()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:st})
  Object.assign(globalThis,{window:{localStorage:st}})
})
test('blockerad åtkomst till själva lagringsobjektet', () => {
  for (const context of [globalThis,window]) Object.defineProperty(context,'localStorage',{configurable:true,get(){throw new DOMException('Blockerad','SecurityError')}})
  assert.equal(getCredits(),0)
  assert.equal(setCredits(3),false)
  assert.equal(canStorePackage(),false)
  assert.equal(writeDraft(slug,{name:'Exempel'}),false)
  purgeOldDrafts()
})
test('blockerade läsningar och rensningar lämnar tidigare data i fred', () => {
  assert.ok(writeDraft(slug,{name:'Exempel'}))
  blocked=true
  assert.equal(readDraft(slug),null)
  assert.equal(clearDrafts(),false)
  assert.equal(hasDrafts(),false)
  assert.equal(grantPackageCredits('prov',3),'unavailable')
  assert.equal(useCredit(slug),false)
  assert.equal(getLastPackageSession(),null)
  assert.equal(refundPendingCredits(slug),0)
  purgeOldDrafts()
  blocked=false
  assert.equal(readDraft(slug)?.name,'Exempel')
})
test('full lagring stoppar ett nytt köp och ett befintligt köp kan sparas en gång efter nytt försök', () => {
  full=true
  assert.equal(canStorePackage(),false)
  assert.equal(grantPackageCredits('prov',3),'unavailable')
  assert.equal(getLastPackageSession(),null)
  full=false
  assert.ok(canStorePackage())
  assert.equal(storage.size,0)
  assert.equal(grantPackageCredits('prov',3),'saved')
  assert.equal(grantPackageCredits('prov',3),'duplicate')
  assert.equal(getCredits(),3)
})
test('äldre paket går att lösa in och ett misslyckat avdrag påverkar inte saldot', () => {
  storage.set('package_processed_sessions','["gammalt"]')
  storage.set('package_credits','3')
  assert.equal(grantPackageCredits('gammalt',3),'duplicate')
  full=true
  assert.equal(useCredit(slug),false)
  assert.equal(getCredits(),3)
  full=false
  assert.equal(useCredit(slug),true)
  assert.equal(getCredits(),2)
  assert.equal(getLastPackageSession(),'gammalt')
  assert.equal(settleCreditPending(slug),true)
  assert.equal(refundPendingCredits(slug),0)
})
test('ingen halv återläggning vid full lagring', () => {
  grantPackageCredits('prov',5)
  useCredit(slug)
  full=true
  assert.equal(refundPendingCredits(slug),0)
  assert.equal(getCredits(),4)
  assert.equal(creditWasRefunded(slug),false)
  full=false
  assert.equal(refundPendingCredits(slug),1)
  assert.equal(refundPendingCredits(slug),0)
  assert.equal(getCredits(),5)
})
test('trasig lagring skriver inte över tidigare betalningsinformation', () => {
  storage.set('package_processed_sessions','{}')
  assert.equal(grantPackageCredits('prov',3),'unavailable')
  assert.equal(storage.get('package_processed_sessions'),'{}')
  assert.equal(useCredit(slug),false)
})
test('nytt utkast kan inte ersätta sparade uppgifter när kvoten är full', () => {
  assert.ok(writeDraft(slug,{name:'Första'}))
  full=true
  assert.equal(writeDraft(slug,{name:'Andra'},{touch:true}),false)
  assert.equal(readDraft(slug)?.name,'Första')
})
