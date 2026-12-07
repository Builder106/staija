import { expect, test } from '@playwright/test'

test.describe('public visitor journeys', () => {
  test('visitor navigates from home to stay connected', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/STAIJA/i)
    // The places orbit the globe and never hold still, so take the keyboard route.
    await page
      .getByRole('navigation', { name: 'Places' })
      .getByRole('link', { name: 'Stay connected' })
      .focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/stay-connected/)
    await expect(
      page.getByRole('heading', { name: 'Stay close to the next cycle.' }),
    ).toBeVisible()
  })

  test('visitor finds their dot and the program that takes them', async ({ page }) => {
    await page.goto('/find')
    await page.getByLabel('Country').selectOption('NGA')
    await page.getByLabel('Age').fill('16')
    await page.getByRole('button', { name: 'Light my dot' }).click()
    await expect(page.getByRole('heading', { name: /You are one of Nigeria's \d+ dots\./ })).toBeVisible()
    await expect(page.getByText(/researchers for every million people \(UNESCO, \d{4}\)/)).toBeVisible()
    await expect(page.getByText(/StepUp Scholars gives you six months/)).toBeVisible()
  })

  test('visitor sees the unavailable state without a provider call', async ({ page }) => {
    const newsletterRequests: string[] = []
    await page.route('**/*', async (route) => {
      if (/newsletter|mailgun|firebaseio|googleapis/.test(route.request().url())) {
        newsletterRequests.push(route.request().url())
        await route.abort()
        return
      }
      await route.continue()
    })

    await page.goto('/stay-connected?from=stepup-scholars&reason=closed')
    await expect(page.getByRole('heading', { name: /StepUp Scholars isn't open right now/i })).toBeVisible()
    await page.getByLabel('Email', { exact: true }).fill('visitor@example.com')
    await page.getByRole('button', { name: /Notify me/i }).click()
    await expect(page.getByRole('alert')).toHaveText(
      'Newsletter sign-ups are temporarily unavailable. Please try again later.',
    )
    expect(newsletterRequests).toEqual([])
  })
})
