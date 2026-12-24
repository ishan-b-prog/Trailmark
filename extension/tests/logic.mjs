import { strict as assert } from "node:assert";
import {
  evaluateUrlPrivacy as privacy,
  detectSensitiveText as warn,
  normalizeUrlForDuplicate as normalized,
} from "../src/privacy/shield.js";
import {
  evaluateAlternative as test,
  infer,
  template,
  minimum,
} from "../src/logic.js";
import { encryptPayload, decryptPayload } from "../src/privacy/crypto.js";
for (const url of [
  "https://netbanking.hdfcbank.com/",
  "https://my.bank.in/",
  "https://mail.google.com",
  "https://web.whatsapp.com",
  "https://web.telegram.org",
  "https://chatgpt.com/c/123",
  "https://mychart.com",
  "https://secure.site.com",
  "https://uidai.gov.in",
  "http://localhost:3000",
  "http://127.0.0.2",
  "http://[::1]/",
  "chrome://settings",
  "edge://settings",
  "https://amazon.in/gp/cart",
  "https://shop.example.org/#/checkout",
  "https://a.example.org/%6cogin",
  "https://example.org/file.pdf?token=foo",
  "https://example.org/?email=a@b.com",
  "https://example.org/#access_token=foo",
  "https://google.com/search?q=personal",
  "https://example.org/?q=test",
  "ftp://example.org",
  "https://example.org/a?secret=test",
  "https://example.org/account",
])
  assert.equal(privacy(url).allowed, false, url);
assert.equal(
  privacy("https://sub.example.org", { userExclusions: ["example.org"] })
    .allowed,
  false,
);
assert.equal(privacy("https://docs.example.org/a.pdf").status, "link_only");
assert.equal(
  normalized("https://example.org/x?utm_medium=email"),
  normalized("https://example.org/x"),
);
for (const text of [
  "OTP 123456",
  "example@test.org",
  "1234 1234 1234",
  "password: sample",
])
  assert(warn(text).length);
assert.deepEqual(infer("₹76,000"), { key: "price", value: 76000 });
assert.equal(infer("16 GB").key, undefined);
assert.equal(infer("512 GB SSD").key, "storage");
assert.equal(infer("2 TB SSD").value, 2048);
assert.equal(infer("1.55 kg").value, 1.55);
const rules = template("Product");
const option = {
  originalDecision: "rejected",
  values: { price: 76000, ram: 16, storage: 256, weight: 1.5 },
};
assert(test(option, rules).blocked);
rules[0].value = 80000;
assert(test(option, rules).reconsidered);
assert(!test({ ...option, manualVeto: true }, rules).reconsidered);
delete option.values.ram;
assert(!test(option, rules).meetsAll);
assert(
  !test(
    { values: { offline: "false", bundleMb: 10 } },
    template("Software Library"),
  ).meetsAll,
);
assert.equal(
  minimum(Array.from({ length: 12 }, () => ({ essential: true }))).length,
  6,
);
const vault = await encryptPayload({ title: "Sample" }, "testing only 1234");
assert.equal(
  (await decryptPayload(vault, "testing only 1234")).title,
  "Sample",
);
await assert.rejects(decryptPayload(vault, "wrong passphrase"));
console.log(
  "PASS privacy, comparison, clipping, minimum restore, vault round trip",
);
{
 const {evaluateUrlPrivacy:check}=await import("../src/privacy/shield.js")
 const cases=[["https://www.amazon.in/Example/dp/B012345678/ref=sr_1?th=1&sr=4",true],["https://www.geeksforgeeks.org/dsa/introduction-to-data-structures-and-algorithms/?ref=home",true],["https://www.amazon.in/gp/cart",false],["https://amazon.in/dp/B012345678?token=private",false],["https://www.geeksforgeeks.org/profile/name",false]]
 for(const [url,outcome] of cases)if(check(url).allowed!==outcome)throw Error(url)
 console.log("PASS public article/product links and sensitive exclusions")
}
