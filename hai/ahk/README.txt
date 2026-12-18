院內 AI 助手（AutoHotkey v2）使用說明
======================================

這是什麼
--------
在院內電腦選取一段文字（病歷、交班、報告），按 Ctrl+Alt+A，選一個範本，
程式就把文字送到院內 AI（intraportal.chimei.org.tw），回覆顯示在小視窗，
看過可以「複製」或「貼回原視窗」。

資料只會送到 https://*.chimei.org.tw 的網址。程式裡寫死了這個檢查，
就算設定檔被改成院外網址也會拒絕送出。

需要 AutoHotkey v2（不是 v1）。腳本第一行有 #Requires AutoHotkey v2.0，
用 v1 開會直接提示版本不對。


資料夾裡的檔案
--------------
hospital_ai.ahk   主程式
config.ini        設定檔（填你自己的欄位）
prompts\          範本，一個 .txt 一個範本，可以自己改或新增
start.bat         啟動用（和 AutoHotkey64.exe 放同一個資料夾才有用）
README.txt        這份說明


第一次設定
----------
1. 準備免安裝版 AutoHotkey v2
   - 已經有 AutoHotkey64.exe（v2）就直接用。
   - 沒有的話，到 autohotkey.com 下載 v2 的 zip 版，解壓縮後只要 AutoHotkey64.exe。
   - 把 AutoHotkey64.exe 放進這個資料夾。

2. 在 DevTools 抓 obj 的完整欄位
   - 在院內 AI 網頁按 F12 → Network，隨便問一個無害問題（例如「22」）。
   - 點 Controller.ashx → Payload → 把 obj 展開，會看到全部欄位。
   - 你之前貼的那份 obj 後面被截斷了（「…」），一定要看完整的。

3. 填 config.ini（用記事本打開）
   - [obj] 區把 ihospital、idept、iuser、iposition 填你自己的值。
   - 第 2 步看到的其他欄位，照「欄位名 = 值」加在 [obj] 下面。
     值是 [] 這種陣列或數字的，寫成 txts = json:[]。
   - user_ques 不用填，程式會自動放你選的文字。
   - 只填你自己的代號。這個檔案之後就含你的代號，不要傳給別人。

4. 啟動
   - 雙擊 start.bat；或把 hospital_ai.ahk 拖到 AutoHotkey64.exe 上。
   - 右下角工作列會出現綠色 H 圖示。

5. 先做離線自我測試
   - 右鍵工作列圖示 → 離線自我測試。這一步不會連網路。
   - 全部打勾（✔）才往下。有 ✘ 的話，把那行截圖給總醫師或開發的同事。

6. 再測試連線（送無害問題）
   - 右鍵工作列圖示 → 測試連線。程式會送「連線測試」這句話，不含病人資料。
   - 視窗會顯示解析出的回答和原始回傳。看到「連線測試成功」就可以用了。
   - 失敗的話，看下面「疑難排解」，或把錯誤訊息截圖給總醫師或開發的同事（截圖前遮掉代號）。


日常使用
--------
- 選取文字 → Ctrl+Alt+A → 選範本（交班摘要、SOAP、出院病摘、報告重點、英文改寫、白話說明）。
- Ctrl+Alt+Q：開一個視窗直接打字問。
- 結果視窗可以先修改內容，再按「複製並關閉」或「貼回原視窗」。
- 想直接貼回不經過視窗：config.ini 的 mode 改成 paste（建議先用 window 一陣子）。
- 快捷鍵可在 config.ini 的 [hotkeys] 改。改完右鍵圖示 → 重新載入。

自己加範本：在 prompts 資料夾新增 .txt（存 UTF-8），第一行寫「標題: 名稱」，
內容裡放 {{TEXT}} 代表你選取的文字。檔名的數字決定選單順序。


注意事項
--------
- AI 的回覆只是草稿，進病歷前一定自己核對，特別是數值、日期、藥物劑量。
- 用程式自動呼叫院內 AI，建議先跟資訊室確認可以，確認後再推給科內同仁一起用。
- 每個人用自己的 iuser，紀錄會記在那個代號下。
- 工具本身不存任何病人資料，也不寫紀錄檔。


疑難排解
--------
- 「設定檔還沒填完」：config.ini 的 [obj] 那四個欄位有空的。
- 「院外網址」錯誤：url 必須是 https://….chimei.org.tw 開頭。
- HTTP 401 / 403，或「回傳的不是 JSON，可能是登入頁」：
  院內 AI 可能需要登入憑證。網頁網址上的 CC 參數看起來像登入 token，
  請在 DevTools 看 Controller.ashx 的 Request Headers 和 Payload 有沒有帶它，
  把畫面截圖給總醫師或開發的同事（遮掉 token 和代號）。
- HTTP 500：多半是 obj 少了欄位，回第 2 步對照完整欄位。
- 憑證錯誤（certificate）：config.ini 的 ignore_cert_errors 改成 1。
- 逾時：網路慢或回覆長，timeout_sec 加大。
- 按快捷鍵沒反應或抓不到選取文字：
  AutoHotkey 要跑在你選取文字的那台電腦上（在 Horizon 裡選取，就在 Horizon 裡執行）。
  也可以加大 copy_wait_sec。
- 貼回時貼出舊內容：paste_delay_ms 加大到 1500。
- 中文變亂碼：config.ini 和範本請用 UTF-8 存檔。
