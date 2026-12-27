import { expect, test, type Page } from "@playwright/test"

type SeedRecord = Record<string, unknown> & { id: string }
type Seed = { estimates?: SeedRecord[]; receipts?: SeedRecord[]; timeEntries?: SeedRecord[] }

const DAY_MS = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()

function line(id: string, description: string, unitPrice: number, overrides: Record<string, unknown> = {}) {
    return { id, itemNumber: 1, category: "PARTS", description, quantity: 1, unit: "ea", unit_price: unitPrice, total: unitPrice, ...overrides }
}

function estimate(id: string, clientName: string, overrides: Record<string, unknown> = {}): SeedRecord {
    return {
        id,
        estimateNumber: `EST-${id}`,
        clientName,
        clientAddress: "12 Cedar Ave",
        summary_note: "",
        taxRate: 0,
        taxAmount: 0,
        totalAmount: 1000,
        createdAt: daysAgo(10),
        updatedAt: daysAgo(5),
        status: "sent",
        synced: true,
        items: [line(`${id}-1`, "Shutoff valve", 1000)],
        ...overrides,
    }
}

function timer(id: string, minutes: number, overrides: Record<string, unknown> = {}): SeedRecord {
    return { id, startTime: daysAgo(4), endTime: daysAgo(4), date: daysAgo(4).slice(0, 10), duration: minutes, ...overrides }
}

async function openJobDesk(page: Page, tab: string, seed: Seed = {}) {
    // The app creates its own database on first load; the seed goes into that one.
    await page.goto(`/jobs?tab=${tab}`)
    await expect(page.getByTestId("job-desk-tab-profit")).toBeVisible()
    await expect(page.getByRole("status")).toHaveCount(0)
    await page.evaluate(async (records) => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open("snapquote-db")
            request.onerror = () => reject(request.error)
            request.onsuccess = () => resolve(request.result)
        })
        const names = Object.keys(records) as Array<keyof typeof records>
        if (names.length > 0) {
            const transaction = database.transaction(names, "readwrite")
            for (const name of names) for (const record of records[name] ?? []) transaction.objectStore(name).put(record)
            await new Promise<void>((resolve, reject) => {
                transaction.oncomplete = () => resolve()
                transaction.onerror = () => reject(transaction.error)
            })
        }
        database.close()
    }, seed)
    await page.reload()
}

test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
})

test("empty job desk explains each section and is reachable from the menu", async ({ page }) => {
    await page.goto("/receipts")
    await page.getByTestId("bottom-nav-more").click()
    await page.getByTestId("more-menu-jobs-link").click()
    await expect(page).toHaveURL(/\/jobs$/)
    await expect(page.getByTestId("job-desk-empty")).toContainText("No won jobs yet")

    for (const [tab, text] of [["budget", "No open quotes"], ["supplies", "Nothing to buy"], ["repeat", "Nobody is due"], ["hours", "3 more finished jobs"]]) {
        await page.getByTestId(`job-desk-tab-${tab}`).click()
        await expect(page.getByTestId("job-desk-empty")).toContainText(text)
        await expect(page.getByTestId(`job-desk-tab-${tab}`)).toHaveAttribute("aria-current", "page")
    }
})

test("attached receipts and timers turn into job profit and survive a reload", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("snapquote_business_profile", JSON.stringify({ state_province: "NY" })))
    await openJobDesk(page, "profit", {
        estimates: [estimate("1", "Rivera", { customerPortalStatus: "approved", totalAmount: 1080, taxAmount: 80, taxRate: 8 })],
        receipts: [
            { id: "r-1", photoUrl: "", vendor: "Other store", amount: 15, date: "2026-12-01", createdAt: daysAgo(4) },
            { id: "r-2", photoUrl: "", vendor: "Pipe Supply", note: "Rivera parts", amount: 300, date: "2026-12-01", createdAt: daysAgo(4) },
        ],
        timeEntries: [timer("t-1", 120, { projectName: "Rivera valve" })],
    })

    await expect(page.getByTestId("profit-status")).toHaveText("Add costs")
    await page.getByTestId("profit-job").getByRole("button").first().click()
    const available = page.getByTestId("cost-attach-row")
    await expect(available).toHaveCount(3)
    await expect(available.first()).toContainText("Mentions this job")
    await expect(available.last()).toContainText("Other store")

    await page.getByRole("button", { name: "Attach Pipe Supply" }).click()
    await expect(page.getByTestId("profit-amount")).toHaveText("$700.00")
    await expect(page.getByTestId("profit-missing")).toContainText("no hours attached")
    await expect(page.getByTestId("profit-status")).toHaveText("Good margin so far")

    await page.getByRole("button", { name: "Attach Rivera valve" }).click()
    await expect(page.getByTestId("profit-status")).toHaveText("Set hourly cost")
    await page.getByTestId("hourly-cost-input").fill("50")
    await expect(page.getByTestId("profit-amount")).toHaveText("$600.00")
    await expect(page.getByTestId("profit-missing")).toHaveCount(0)
    await expect(page.getByTestId("profit-status")).toHaveText("Good margin")

    await page.reload()
    await expect(page.getByTestId("profit-amount")).toHaveText("$600.00")
    await expect(page.getByTestId("profit-total")).toHaveText("$600.00")

    await page.getByTestId("profit-job").getByRole("button").first().click()
    await page.getByRole("button", { name: "Remove Pipe Supply" }).click()
    await expect(page.getByTestId("profit-amount")).toHaveText("$900.00")
})

test("budget cuts respect locked lines and open as a separate quote", async ({ page }) => {
    await openJobDesk(page, "budget", {
        estimates: [estimate("2", "Chen", {
            taxRate: 10,
            taxAmount: 100,
            totalAmount: 1100,
            items: [line("a", "Replace vanity", 500), line("b", "Tile backsplash", 300), line("c", "Paint trim", 200)],
        })],
    })

    // No region in the profile means Ontario, so money shows in Canadian dollars.
    await expect(page.getByTestId("budget-new-total")).toHaveText("CA$1,100.00")
    await page.getByTestId("budget-input").fill("900")
    await expect(page.getByTestId("budget-fit")).toHaveText("CA$200.00 over budget")

    await page.getByRole("button", { name: "Always keep Paint trim" }).click()
    await page.getByTestId("budget-suggest").click()
    await expect(page.getByTestId("budget-new-total")).toHaveText("CA$770.00")
    await expect(page.getByTestId("budget-fit")).toHaveText("Fits the budget")
    await expect(page.getByRole("checkbox", { name: /Tile backsplash/ })).not.toBeChecked()
    await expect(page.getByRole("checkbox", { name: /Paint trim/ })).toBeChecked()

    await page.getByTestId("budget-open").click()
    await expect(page).toHaveURL(/\/new-estimate/)
    await expect(page.getByText("Estimate duplicated! Edit and save.")).toBeVisible()
    await expect(page.locator("body")).toContainText("$770.00")

    await page.goto("/jobs?tab=budget")
    await expect(page.getByTestId("budget-line")).toHaveCount(3)
})

test("budget keeps labor locked until the contractor unlocks it", async ({ page }) => {
    await openJobDesk(page, "budget", {
        estimates: [estimate("11", "Chen", { items: [line("a", "Replace vanity", 1800), line("b", "Tile backsplash", 640), line("c", "Labor", 1140, { category: "LABOR" })] })],
    })

    await page.getByTestId("budget-input").fill("3000")
    await page.getByTestId("budget-suggest").click()
    await expect(page.getByRole("checkbox", { name: /Tile backsplash/ })).not.toBeChecked()
    const labor = page.getByRole("checkbox", { name: /Labor/ })
    await expect(labor).toBeChecked()
    await expect(labor).toBeDisabled()

    await page.getByRole("button", { name: "Always keep Labor" }).click()
    await labor.uncheck()
    await expect(page.getByTestId("budget-new-total")).toHaveText("CA$1,800.00")
})

test("budget warns when a line has no price instead of calling the quote a fit", async ({ page }) => {
    await openJobDesk(page, "budget", {
        estimates: [estimate("10", "Chen", { items: [line("a", "Replace vanity", 500), line("b", "Tile backsplash (Price TBD)", 0)] })],
    })

    await page.getByTestId("budget-input").fill("600")
    await expect(page.getByTestId("budget-unpriced")).toContainText("1 line has no price yet")
    await expect(page.getByTestId("budget-fit")).toHaveCount(0)

    await page.getByRole("checkbox", { name: /Tile backsplash/ }).uncheck()
    await expect(page.getByTestId("budget-unpriced")).toHaveCount(0)
    await expect(page.getByTestId("budget-fit")).toHaveText("Fits the budget")
})

test("supply run merges parts, remembers ticks and copies no prices", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    const approved = { customerPortalStatus: "approved", customerApprovedAt: daysAgo(3) }
    await openJobDesk(page, "supplies", {
        estimates: [
            estimate("3", "Rivera", { ...approved, items: [line("a", "PEX pipe", 2, { quantity: 10, unit: "LF" }), line("b", "Shutoff valve", 87)] }),
            estimate("4", "Chen", { ...approved, items: [line("c", "PEX pipe", 2, { quantity: 5, unit: "LF" })] }),
            estimate("5", "Old Job", { ...approved, customerApprovedAt: daysAgo(90), items: [line("d", "Drywall sheet", 20)] }),
        ],
    })

    await expect(page.getByTestId("supply-line")).toHaveCount(2)
    await expect(page.getByTestId("supply-line").filter({ hasText: "PEX pipe" })).toContainText("15 LF")
    await page.getByRole("checkbox", { name: /Shutoff valve/ }).check()
    await expect(page.getByTestId("supplies-count")).toHaveText("1 of 2 left to buy")

    await page.reload()
    await expect(page.getByRole("checkbox", { name: /Shutoff valve/ })).toBeChecked()
    await page.getByTestId("supplies-copy").click()
    await expect(page.getByTestId("toast-message")).toContainText("Supply list copied.")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("[ ] 15 LF - PEX pipe (Rivera, Chen)")

    await page.getByRole("checkbox", { name: /Old Job/ }).check()
    await expect(page.getByTestId("supply-line")).toHaveCount(3)
})

test("repeat work lists a due customer, starts a quote and stays hidden once dismissed", async ({ page }) => {
    await openJobDesk(page, "repeat", {
        estimates: [estimate("6", "Patel", { status: "paid", paymentCompletedAt: daysAgo(400), items: [line("a", "Install 50 gal water heater", 1000)] })],
    })

    const item = page.getByTestId("repeat-item")
    await expect(item).toContainText("water heater flush")
    await item.getByRole("button", { name: "Start quote" }).click()
    await expect(page).toHaveURL(/\/new-estimate\?capture=type/)

    await page.goto("/jobs?tab=repeat")
    await page.getByRole("button", { name: /Hide water heater flush/ }).click()
    await expect(item).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId("job-desk-empty")).toContainText("Nobody is due")
})

test("hours check needs three finished jobs before it gives a correction", async ({ page }) => {
    const labor = [line("l", "Labor", 90, { category: "LABOR", unit: "hr", quantity: 4 })]
    const paid = ["7", "8", "9"].map((id) => estimate(id, `Client ${id}`, { status: "paid", items: labor }))
    await openJobDesk(page, "hours", {
        estimates: paid,
        timeEntries: [timer("t-7", 300, { estimateId: "7" }), timer("t-8", 300, { estimateId: "8" })],
    })
    await expect(page.getByTestId("job-desk-empty")).toContainText("1 more finished job needed")

    await openJobDesk(page, "hours", { timeEntries: [timer("t-9", 300, { estimateId: "9" })] })
    await expect(page.getByTestId("hours-verdict")).toHaveText("Your jobs take 25% longer than you quote.")
    await page.getByTestId("hours-guess-input").fill("8")
    await expect(page.getByTestId("hours-suggestion")).toContainText("10h")
})
