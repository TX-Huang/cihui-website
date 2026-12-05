// 素材後台在網頁上標的 data-t（docs/asset-admin.md G1、G4）拿掉，舊的測試照原本的樣子比對網頁。
// data-t 本身由 test/text-admin.test.mjs 檢查。
export const untag = (html) => html.replace(/<span data-t="t\d+">([^<]*)<\/span>/g, "$1").replace(/ data-t="t\d+"/g, "").replace(/ data-no-t="[^"]*"/g, "");
