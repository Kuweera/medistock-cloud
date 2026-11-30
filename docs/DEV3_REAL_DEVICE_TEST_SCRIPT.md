# Real-device test: pharmacy dispensing, offline and refused (Developer 3, zip 2)

**Why:** my automated tests use a stand-in for the Firebase SDK. Two things can only be proven on real devices: the "not synced yet" mark in History, and the journal after the app is closed.
**Use:** a TEST facility, a test medicine with about 20 in stock (call it TESTMED), and two test prescriptions **P1** and **P2** for TESTMED, 6 tablets each, for one test patient. Sign in as a pharmacist who may dispense.
**Devices:** Part 1 needs one phone. Part 2 needs the phone (A) and a second device, phone or computer (B), signed in to the same facility.
**Before you start:** write down the TESTMED stock in Inventory: S = ______.

## Part 1: offline, close the app, reopen offline, reconnect (phone A)
| # | Do this | Expected | Pass? |
|---|---|---|---|
| 1 | Open Pharmacy, open P1. Turn on airplane mode (Wi-Fi and mobile data off). | Screen still works. | |
| 2 | Dispense **3** tablets of P1, pay in full, confirm. | The receipt appears **at once**. It says **"not synced yet"** (small orange mark). | |
| 3 | On the receipt tap **Share** (or **Download text**). Open the text. | The text contains **"NOT YET CONFIRMED by the server"** at the top and the bottom. | |
| 4 | Look at the header. | It says **"Changes waiting to sync (N)"**. N counts documents (about 7 to 8 for one paid dispensing), not dispensings. | |
| 5 | Open the **History** tab. | The new row shows **"not synced yet"**, not "Confirmed". | |
| 6 | Go back to the queue, open P1. | It shows "not synced yet: 3 dispensed on this device..." and 3 outstanding, not 6. | |
| 7 | **Close the app completely** (swipe it away). Still in airplane mode, reopen it. | You are still signed in. The header still says waiting. | |
| 8 | Open **History**, tap the row. | The row still has the mark. The receipt is there and still says "NOT YET CONFIRMED by the server". | |
| 9 | Turn airplane mode **off**. Wait up to 1 minute. | The header counter **disappears**. | |
| 10 | History again. | The row now says **"Confirmed"**. The receipt no longer has the warning line. | |
| 11 | Check Inventory and Sales. | TESTMED stock is **S minus 3, once**. Exactly one receipt "D-" plus 8 characters for this dispensing. | |

## Part 2: a refused dispensing, then "Seen" after a reload (A and B)
| # | Do this | Expected | Pass? |
|---|---|---|---|
| 1 | On **both** devices open P2. | Both show 6 outstanding. | |
| 2 | On **A** turn on airplane mode. Dispense **6** of P2, confirm. | A shows the receipt with "not synced yet". | |
| 3 | On **B** (online) dispense **6** of P2, confirm. | B shows "Dispensed and confirmed". | |
| 4 | On **A** turn airplane mode **off**. Wait up to 1 minute. | A shows a red banner **"1 dispensing not accepted by the server"**. | |
| 5 | On A open **History**. | The row says **"not accepted by the server"** with a reason such as "already dispensed on another device", and the sentence that **the medicine may already have been handed over and the pharmacist must decide**. | |
| 6 | Check Inventory. | TESTMED stock is S minus 3 (Part 1) minus 6 (only B's dispensing). **Not** minus 12. | |
| 7 | On A **close the app completely** and reopen it (online). | The banner and the row are **still there**. | |
| 8 | Press **Seen**. | The row and the banner disappear. | |
| 9 | Reload or close and reopen the app. | They stay gone. | |

## Please report
For every row: pass or fail. For any fail: what you saw (screenshot), the time, the device and browser, and whether the app was online or offline.
Also note anything strange: the counter stuck above 0 after reconnecting, a row shown twice, a "not accepted" row for a dispensing that really went through, or stock that moved twice.

**Cleanup:** the test dispensings stay in the records. Use the TEST facility only.
