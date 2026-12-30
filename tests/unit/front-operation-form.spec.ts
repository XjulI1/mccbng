import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OperationForm from '@/components/OperationForm.vue'
import { useBienStore } from '@/stores/bien'
import { useCategoryStore } from '@/stores/category'
import { useOperationStore } from '@/stores/operation'

const { suggestCategories, route } = vi.hoisted(() => ({
  suggestCategories: vi.fn(),
  route: { params: {} as { id?: string } }
}))

vi.mock('@/services/operation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/operation')>()),
  suggestCategories
}))
mockNuxtImport('useRoute', () => () => route)

const mountForm = () => mount(OperationForm)
const selectedCategory = (form: ReturnType<typeof mountForm>) =>
  (form.get('#operation-category').element as HTMLSelectElement).value
const waitForSuggestions = async () => {
  await vi.advanceTimersByTimeAsync(600)
  await flushPromises()
}

describe('OperationForm : suggestion de catégorie', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    suggestCategories.mockReset().mockResolvedValue([{ IDcat: 20, weight: 95 }])
    useCategoryStore().setCategoryList([{ IDcat: 20, Nom: 'Frais G.' }, { IDcat: 56, Nom: 'Placements' }])
    vi.spyOn(useBienStore(), 'fetchBiens').mockImplementation((() => undefined) as never)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('présélectionne la suggestion à la création', async () => {
    route.params = {}
    const form = mountForm()

    await form.get('#operation-name').setValue('Ajustement')
    await waitForSuggestions()

    expect(selectedCategory(form)).toBe('20')
  })

  it('garde la catégorie d\'une opération modifiée, même si son titre change', async () => {
    route.params = { id: '12' }
    vi.spyOn(useOperationStore(), 'operationFromCurrentList').mockReturnValue({
      IDop: 12, NomOp: 'Ajustement', MontantOp: 31, DateOp: '2026-12-30T00:00:00.000Z', IDcompte: 1, IDcat: 56
    } as never)
    const form = mountForm()

    await form.get('#operation-name').setValue('Ajustement PEG')
    await waitForSuggestions()

    expect(suggestCategories).toHaveBeenCalled()
    expect(form.text()).toContain('Frais G. (95%)')
    expect(selectedCategory(form)).toBe('56')
  })
})
