# Real-device test: pharmacy dispensing, offline and refused (Developer 3, zip 2, script v3)

**Why:** my automated tests use a stand-in for the Firebase SDK. Two things can only be proven on real devices: the "not synced yet" mark in History, and the journal after the app is closed.

## Setup
- A TEST facility. Sign in as a pharmacist who may dispense.
- **TESTMED**: a test medicine with **20 tablets in stock and NO batch record** (no batch number, no expiry date). This is normal: Sales sells such medicines too. Pharmacy needs one extra tick for it (see "The boxes" below).
- Two test patients, each with a prescription of 6 tablets of TESTMED: **P1** and **P2**.
- Write down the stock in Inventory before you start: S = ______ (should be 20).
- Part 1 needs one phone. Part 2 needs the phone (**A**) and a second device, phone or computer (**B**), signed in to the same facility.

## The boxes (every dispensing in this script)
Open the prescription, then work down the screen. The green **Confirm dispensing** button stays **grey** until all of these are done:
1. **Step 1:** tick **"This is the right patient."**
2. **Step 2:** tick **"The medicine, form and strength I am giving out match the prescription."**
   - A warning such as *"The strength 500mg is not in the stock item name. Check the strength on the pack."* may appear in step 2, just above this box. It is only a reminder: look at the pack, then tick the box.
3. **Step 4** (TESTMED has no batch record): tick **"I have checked the pack and it is not expired. Dispense without a batch record."** (This box only appears for a medicine without a batch record.)
4. **Step 4:** the quantity to dispense (the number you are told below).
5. **Step 5:** the price (it is usually filled in; otherwise type it, 0 if there is no charge) and **choose how it is paid: tap "Paid in full".** One of the three payment buttons must be chosen.

**If the button is grey:** a yellow box right above it says **"Cannot confirm yet."** and names what is missing, in the order of the steps. Do what it says. If the button is grey and **no** yellow line is shown, that is a defect: take a screenshot and report it.
After you tap Confirm, the receipt appears at once with its number **"Receipt: D-" and 8 letters or digits**.

## Part 1: offline, close the app, reopen offline, reconnect (phone A)
| # | Do this | Expected | Pass? |
|---|---|---|---|
| 1 | Open Pharmacy, open **P1**. Turn on airplane mode (Wi-Fi and mobile data off). | The screen still works. | |
| 2 | Dispense **3** tablets of P1: tick the boxes above (steps 1, 2 and 4), enter 3, choose **Paid in full**, tap Confirm. **Screenshot.** | The receipt appears **at once**. It shows "Receipt: D-xxxxxxxx" and a small orange **"not synced yet"**. | |
| 3 | On the receipt tap **Share** (or **Download text**) and open the text. | The text contains **"NOT YET CONFIRMED by the server"** at the top and at the bottom. | |
| 4 | Look at the header. **Screenshot.** | It says **"Changes waiting to sync (N)"**. N counts documents, not dispensings: **about 4 for a fully paid dispensing** (the batch, the medicine, the receipt, the sale); about 7 to 8 if part or all of it is on credit. | |
| 5 | Open the **History** tab. **Screenshot.** | The new row shows **"not synced yet"**, not "Confirmed". | |
| 6 | Go back to the queue and look at **P1** in the list, then open it. **Screenshot of both.** | The list card shows "not synced yet: 3 ... dispensed on this device". The open card shows **3 outstanding, not 6**, and the same notice. | |
| 7 | **Close the app completely** (swipe it away). **Still in airplane mode**, reopen it. | You are still signed in. The header still says "Changes waiting to sync". | |
| 8 | Still offline after reopening: open **History**, tap the row. **Screenshot.** | The row **still has "not synced yet"**. The **receipt is still there** (same "D-" number as before) and still says "NOT YET CONFIRMED by the server". P1 still shows 3 outstanding. | |
| 9 | Turn airplane mode **off**. Wait up to 1 minute. | The header counter **disappears**. | |
| 10 | History again. | The row now says **"Confirmed"**. The receipt no longer has the warning line. | |
| 11 | Check Inventory and Sales. | TESTMED stock is **S minus 3, once** (17). Exactly one receipt "D-" plus 8 characters for this dispensing. | |

## Part 2: a refused dispensing, then "Seen" after a reload (A and B)
| # | Do this | Expected | Pass? |
|---|---|---|---|
| 1 | On **both** devices open **P2**. | Both show 6 outstanding. | |
| 2 | On **A** turn on airplane mode. Dispense **6** of P2: tick the boxes (steps 1, 2 and 4), enter 6, choose **Paid in full**, tap Confirm. | A shows the receipt with "not synced yet". | |
| 3 | On **B** (online) dispense **6** of P2 the same way: tick the boxes (steps 1, 2 and 4), enter 6, choose **Paid in full**, tap Confirm. | B shows "Dispensed and confirmed". | |
| 4 | On **A** turn airplane mode **off**. Wait up to 1 minute. | A shows a red banner **"1 dispensing not accepted by the server"**. | |
| 5 | On A open **History**. **Screenshot.** | The row says **"not accepted by the server"** and the reason: **"Another device dispensed this prescription first, so this screen was out of date. The server already shows 6 dispensed."** (it can take a few seconds to appear), and the sentence that **the medicine may already have been handed over and the pharmacist must decide**. It must **not** show a word like "permission-denied". If it shows "The server refused it. Another device may have dispensed this prescription first, or ..." instead, report it: the screen could not read the server. | |
| 6 | Check Inventory. | TESTMED stock is S minus 3 (Part 1) minus 6 (only B's dispensing) = **11**. **Not** 5. | |
| 7 | On A **close the app completely** and reopen it **online**. **Screenshot.** | The red banner and the "not accepted by the server" row are **still there**, with the same reason. | |
| 8 | Press **Seen**. | The row and the banner disappear. | |
| 9 | Reload or close and reopen the app. | They stay gone. | |

## Please report
For every row: pass or fail. For any fail: what you saw (screenshot), the time, the device and browser, and whether the app was online or offline. If the Confirm button was grey, copy the yellow "Cannot confirm yet" text.
If a line starting **"Items saved by an older version of this page"** appears (green, grey or red), or a box with that title, write down the box: patient, medicine, quantity and the "Saved ..." time of each item. It means something was saved by an OLDER version of the app on this phone; this version never puts anything in that list.
Also note anything strange: the counter stuck above 0 after reconnecting, a row shown twice, a "not accepted" row for a dispensing that really went through, or stock that moved twice.

**Cleanup:** the test dispensings stay in the records. Use the TEST facility only.
