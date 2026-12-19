; ============================================================
;  院內 AI 助手 (AutoHotkey v2)
;  選取文字 → 按快捷鍵 → 選範本 → 送到院內 AI → 顯示或貼回
;  只會送到 https://*.chimei.org.tw，資料不出院內網路。
;  設定在 config.ini，範本在 prompts\*.txt。
; ============================================================
#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent

App.Start()

; ------------------------------------------------------------
class App {
    static Templates := []
    static AllowedSuffix := ".chimei.org.tw"

    static Start() {
        try {
            Config.Load()
        } catch Error as e {
            MsgBox(e.Message "`n`n請把 config.ini 放在和 hospital_ai.ahk 同一個資料夾。", "院內 AI 助手", "Icon!")
            ExitApp()
        }
        App.Templates := App.LoadTemplates()
        App.SetupTray()
        App.SetupHotkeys()
        probs := App.ConfigProblems()
        if (probs != "")
            TrayTip("設定檔還沒填完：" probs "`n右鍵工作列圖示 → 開啟設定檔", "院內 AI 助手", "Iconx")
        else
            TrayTip("已啟動。選取文字後按 " Config.Get("hotkeys", "templates", "^!a") " 選範本。", "院內 AI 助手")
    }

    ; ---------- 工作列選單與快捷鍵 ----------
    static SetupTray() {
        A_IconTip := "院內 AI 助手"
        tm := A_TrayMenu
        tm.Delete()
        tm.Add("問院內 AI…", (*) => App.ShowAskBox())
        tm.Add()
        tm.Add("離線自我測試", (*) => App.SelfTest())
        tm.Add("測試連線（送無害問題）", (*) => App.TestConnection())
        tm.Add()
        tm.Add("開啟設定檔", (*) => Run('notepad.exe "' A_ScriptDir '\config.ini"'))
        tm.Add("開啟範本資料夾", (*) => Run(A_ScriptDir "\prompts"))
        tm.Add("重新載入", (*) => Reload())
        tm.Add()
        tm.Add("結束", (*) => ExitApp())
    }

    static SetupHotkeys() {
        hk1 := Config.Get("hotkeys", "templates", "^!a")
        hk2 := Config.Get("hotkeys", "ask", "^!q")
        try {
            Hotkey(hk1, (*) => App.OnTemplateHotkey())
        } catch Error as e {
            MsgBox("快捷鍵設定有誤（templates）：" hk1, "院內 AI 助手", "Icon!")
        }
        try {
            Hotkey(hk2, (*) => App.ShowAskBox())
        } catch Error as e {
            MsgBox("快捷鍵設定有誤（ask）：" hk2, "院內 AI 助手", "Icon!")
        }
    }

    ; ---------- 主流程：選取文字 → 範本選單 ----------
    static OnTemplateHotkey() {
        hwnd := WinExist("A")
        KeyWait("Ctrl", "T1")
        KeyWait("Alt", "T1")
        KeyWait("Shift", "T1")
        KeyWait("LWin", "T1")
        if !App.CheckConfigReady()
            return
        text := App.CopySelection()
        if (Trim(text) = "") {
            if (Trim(A_Clipboard) != "" && MsgBox("沒抓到選取的文字。要改用剪貼簿裡現在的內容嗎？", "院內 AI 助手", "YesNo Icon?") = "Yes")
                text := A_Clipboard
            else
                return
        }
        if (App.Templates.Length = 0) {
            MsgBox("prompts 資料夾裡沒有範本（.txt）。", "院內 AI 助手", "Icon!")
            return
        }
        m := Menu()
        for tpl in App.Templates
            m.Add(tpl.title, App.MakeTemplateCallback(tpl, text, hwnd))
        m.Add()
        m.Add("取消", (*) => 0)
        m.Show()
    }

    static MakeTemplateCallback(tpl, text, hwnd) {
        return (*) => App.Run(App.Fill(tpl, text), hwnd, tpl.title)
    }

    static Fill(tpl, text) {
        if InStr(tpl.body, "{{TEXT}}")
            return StrReplace(tpl.body, "{{TEXT}}", text)
        return tpl.body "`n`n" text
    }

    ; ---------- 自由提問視窗 ----------
    static ShowAskBox() {
        if !App.CheckConfigReady()
            return
        hwnd := WinExist("A")
        g := Gui("+AlwaysOnTop", "問院內 AI")
        g.SetFont("s11", "Microsoft JhengHei UI")
        g.Add("Text", , "輸入問題（可貼上病歷文字），按「送出」：")
        ed := g.Add("Edit", "w600 h220 Multi WantReturn")
        btn := g.Add("Button", "w120", "送出")
        btn.OnEvent("Click", (*) => App.AskBoxSubmit(g, ed, hwnd))
        g.OnEvent("Escape", (*) => g.Destroy())
        g.Show()
    }

    static AskBoxSubmit(g, ed, hwnd) {
        q := ed.Value
        g.Destroy()
        if (Trim(q) = "")
            return
        App.Run(q, hwnd, "自由提問")
    }

    ; ---------- 送出並處理回覆 ----------
    static Run(prompt, hwnd, title) {
        maxc := Integer(Config.Get("output", "max_chars", 8000))
        if (StrLen(prompt) > maxc) {
            if (MsgBox("內容有 " StrLen(prompt) " 字，超過設定的 " maxc " 字，院內 AI 可能截斷或失敗。還是要送嗎？", "院內 AI 助手", "YesNo Icon!") != "Yes")
                return
        }
        ToolTip("院內 AI 處理中…（" title "）")
        answer := ""
        try {
            answer := App.Ask(prompt)
        } catch Error as e {
            ToolTip()
            MsgBox("沒有成功：`n" e.Message, "院內 AI 助手", "Icon!")
            return
        }
        ToolTip()
        if (Config.Get("output", "strip_markdown", "1") = "1")
            answer := App.StripMarkdown(answer)
        if (Config.Get("output", "mode", "window") = "paste" && hwnd)
            App.PasteBack(answer, hwnd)
        else
            App.ShowResult(answer, hwnd, title)
    }

    static Ask(question) {
        url := Config.Get("server", "url", "")
        App.CheckUrl(url)
        respText := Http.PostJson(url, App.BuildRequestBody(question))
        return App.ExtractAnswer(respText)
    }

    ; 只允許 https://*.chimei.org.tw，避免病人資料被誤送到院外
    static CheckUrl(url) {
        if !RegExMatch(url, "i)^https://([^/:?#]+)", &m)
            throw Error("config.ini 的 url 必須是 https:// 開頭的院內網址。目前是：" url)
        host := StrLower(m[1])
        suffix := App.AllowedSuffix
        if !(host = SubStr(suffix, 2) || SubStr(host, -StrLen(suffix)) = suffix)
            throw Error("為了讓病人資料留在院內，這個工具只會送到 chimei.org.tw 底下的網址。目前設定的主機是：" host)
    }

    static BuildRequestBody(question) {
        body := Map()
        for k, v in Config.Section("request")
            body[k] := App.ToJsonValue(v)
        if !body.Has("imode")
            body["imode"] := "User-Prompt"
        if !body.Has("other")
            body["other"] := "special"
        obj := Map()
        for k, v in Config.Section("obj")
            obj[k] := App.ToJsonValue(v)
        obj["user_ques"] := question
        body["obj"] := obj
        return Json.Stringify(body)
    }

    ; config 裡寫 json:[] 或 json:0 之類，會原樣放進 JSON（不加引號）
    static ToJsonValue(v) {
        if (SubStr(v, 1, 5) = "json:") {
            raw := Trim(SubStr(v, 6))
            Json.Parse(raw)   ; 格式錯會在這裡報錯
            return JsonRaw(raw)
        }
        return v
    }

    ; 回覆在 [0].vectors[0].Summary；沒有的話改讀 API_BACK 裡的 content
    static ExtractAnswer(respText) {
        data := ""
        try {
            data := Json.Parse(respText)
        } catch Error as e {
            throw Error("院內 AI 回傳的不是 JSON，可能是登入頁或錯誤頁。前 300 字：`n" SubStr(respText, 1, 300))
        }
        node := data
        if (node is Array) && node.Length
            node := node[1]
        if (node is Map) && node.Has("vectors") && (node["vectors"] is Array) && node["vectors"].Length {
            v := node["vectors"][1]
            if (v is Map) {
                if v.Has("Summary") && (Trim(v["Summary"]) != "")
                    return v["Summary"]
                if v.Has("API_BACK") && (v["API_BACK"] != "") {
                    try {
                        back := Json.Parse(v["API_BACK"])
                        if (back is Map) && back.Has("content") && (back["content"] != "")
                            return back["content"]
                    }
                }
            }
        }
        throw Error("回傳格式和預期不同，找不到 vectors[0].Summary。前 300 字：`n" SubStr(respText, 1, 300))
    }

    ; ---------- 結果視窗 ----------
    static ShowResult(answer, hwnd, title) {
        g := Gui("+Resize +AlwaysOnTop +MinSize400x250", "院內 AI 回覆：" title)
        g.SetFont("s11", "Microsoft JhengHei UI")
        ed := g.Add("Edit", "x10 y10 w720 h420 Multi WantTab", App.ToCrLf(answer))
        b1 := g.Add("Button", "x10 w150", "複製並關閉")
        b2 := g.Add("Button", "x+10 w150", "貼回原視窗")
        b3 := g.Add("Button", "x+10 w100", "關閉")
        if !hwnd
            b2.Enabled := false
        b1.OnEvent("Click", (*) => (A_Clipboard := ed.Value, g.Destroy()))
        b2.OnEvent("Click", (*) => App.PasteFromGui(g, ed, hwnd))
        b3.OnEvent("Click", (*) => g.Destroy())
        g.OnEvent("Escape", (*) => g.Destroy())
        g.OnEvent("Size", (gui, minMax, w, h) => App.OnResultSize(ed, b1, b2, b3, minMax, w, h))
        g.Show()
    }

    static OnResultSize(ed, b1, b2, b3, minMax, w, h) {
        if (minMax = -1)
            return
        ed.Move(, , w - 20, h - 60)
        b1.Move(, h - 40)
        b2.Move(, h - 40)
        b3.Move(, h - 40)
    }

    static PasteFromGui(g, ed, hwnd) {
        text := ed.Value
        g.Destroy()
        App.PasteBack(text, hwnd)
    }

    ; ---------- 剪貼簿 ----------
    static CopySelection() {
        saved := ClipboardAll()
        A_Clipboard := ""
        Send("^c")
        ok := ClipWait(Number(Config.Get("output", "copy_wait_sec", 2)))
        text := ok ? A_Clipboard : ""
        A_Clipboard := saved
        return text
    }

    static PasteBack(text, hwnd) {
        saved := ClipboardAll()
        A_Clipboard := App.ToCrLf(text)
        try WinActivate(hwnd)
        try WinWaitActive(hwnd, , 2)
        Send("^v")
        Sleep(Integer(Config.Get("output", "paste_delay_ms", 800)))
        A_Clipboard := saved
    }

    ; ---------- 範本 ----------
    static LoadTemplates() {
        list := []
        names := ""
        Loop Files, A_ScriptDir "\prompts\*.txt"
            names .= A_LoopFileName "`n"
        names := RTrim(names, "`n")
        if (names = "")
            return list
        names := Sort(names)
        Loop Parse, names, "`n" {
            raw := FileRead(A_ScriptDir "\prompts\" A_LoopField, "UTF-8")
            raw := StrReplace(raw, "`r`n", "`n")
            title := RegExReplace(A_LoopField, "i)\.txt$")
            if RegExMatch(raw, "i)^\s*(?:標題|title)\s*[:：]\s*([^\n]+)", &m) {
                title := Trim(m[1])
                raw := LTrim(SubStr(raw, StrLen(m[0]) + 1), "`n")
            }
            list.Push({title: title, body: raw})
        }
        return list
    }

    ; ---------- 文字處理 ----------
    static StripMarkdown(t) {
        fence := Chr(96) Chr(96) Chr(96)
        out := ""
        Loop Parse, t, "`n", "`r" {
            line := A_LoopField
            if (SubStr(LTrim(line), 1, 3) = fence)
                continue
            line := RegExReplace(line, "^(\s*)#{1,6}\s+", "$1")
            line := StrReplace(line, "**")
            line := StrReplace(line, Chr(96))
            out .= RTrim(line) "`n"
        }
        return RTrim(out, "`n")
    }

    static ToCrLf(t) {
        return StrReplace(StrReplace(t, "`r`n", "`n"), "`n", "`r`n")
    }

    ; ---------- 設定檢查 ----------
    static ConfigProblems() {
        p := ""
        for key in ["ihospital", "idept", "iuser", "iposition"] {
            if (Config.Get("obj", key, "") = "")
                p .= key " "
        }
        return (p = "") ? "" : "obj 區還沒填 " Trim(p)
    }

    static CheckConfigReady() {
        probs := App.ConfigProblems()
        if (probs = "")
            return true
        if (MsgBox("設定檔還沒填完：" probs "`n`n要現在打開 config.ini 嗎？（填完存檔後，右鍵工作列圖示 → 重新載入）", "院內 AI 助手", "YesNo Icon!") = "Yes")
            Run('notepad.exe "' A_ScriptDir '\config.ini"')
        return false
    }

    ; ---------- 測試 ----------
    static TestConnection() {
        if !App.CheckConfigReady()
            return
        q := "連線測試：請只回覆「連線測試成功」這六個字。"
        ToolTip("測試連線中…")
        raw := ""
        try {
            url := Config.Get("server", "url", "")
            App.CheckUrl(url)
            raw := Http.PostJson(url, App.BuildRequestBody(q))
        } catch Error as e {
            ToolTip()
            MsgBox("連線測試失敗：`n" e.Message, "院內 AI 助手", "Icon!")
            return
        }
        ToolTip()
        ans := ""
        try {
            ans := App.ExtractAnswer(raw)
        } catch Error as e {
            ans := "（解析失敗）" e.Message
        }
        App.ShowResult("【解析出的回答】`n" ans "`n`n【原始回傳（前 3000 字）】`n" SubStr(raw, 1, 3000), 0, "連線測試")
    }

    static SelfTest() {
        r := ""
        ; 1. 解析範例回傳（Summary）
        try {
            ans := App.ExtractAnswer(App.SampleResponse())
            r .= (InStr(ans, "22 是一個偶數") = 1 ? "✔ 解析範例回傳（Summary）" : "✘ 解析範例回傳：內容不對") "`n"
        } catch Error as e {
            r .= "✘ 解析範例回傳：" e.Message "`n"
        }
        ; 2. Summary 空白時改讀 API_BACK
        try {
            ans := App.ExtractAnswer('[{"vectors":[{"Summary":"","API_BACK":"{\"content\":\"備援成功\\n第二行\"}"}]}]')
            r .= (ans == "備援成功`n第二行" ? "✔ 備援讀 API_BACK" : "✘ 備援讀 API_BACK：內容不對") "`n"
        } catch Error as e {
            r .= "✘ 備援讀 API_BACK：" e.Message "`n"
        }
        ; 3. 組裝請求後再解析，確認中文與特殊字元不會壞
        try {
            q := 'He said "hi" \ C:\temp' "`n第二行`t有 tab ✓ 😀"
            back := Json.Parse(App.BuildRequestBody(q))
            ok := (back["obj"]["user_ques"] == q) && back.Has("imode") && back.Has("other")
            r .= (ok ? "✔ 組裝請求（中文、引號、換行、emoji）" : "✘ 組裝請求：往返不一致") "`n"
        } catch Error as e {
            r .= "✘ 組裝請求：" e.Message "`n"
        }
        ; 4. UTF-8 編碼
        try {
            arr := Http.Utf8Bytes("中")
            ok := (arr.MaxIndex() = 2) && (arr[0] = 0xE4) && (arr[1] = 0xB8) && (arr[2] = 0xAD)
            r .= (ok ? "✔ UTF-8 編碼" : "✘ UTF-8 編碼不對") "`n"
        } catch Error as e {
            r .= "✘ UTF-8 編碼：" e.Message "`n"
        }
        ; 5. 院外網址會被擋
        blocked := false
        try {
            App.CheckUrl("https://example.com/api")
        } catch {
            blocked := true
        }
        r .= (blocked ? "✔ 院外網址會被擋下" : "✘ 院外網址沒有被擋") "`n"
        ; 6. 設定與範本
        probs := App.ConfigProblems()
        r .= (probs = "" ? "✔ 設定檔必要欄位都有填" : "⚠ 設定檔：" probs) "`n"
        try {
            App.CheckUrl(Config.Get("server", "url", ""))
            r .= "✔ 設定檔網址在院內" "`n"
        } catch Error as e {
            r .= "✘ " e.Message "`n"
        }
        r .= (App.Templates.Length ? "✔ 讀到 " App.Templates.Length " 個範本" : "⚠ prompts 資料夾沒有範本") "`n"
        MsgBox(r "`n（這個測試不會連網路）", "院內 AI 助手：離線自我測試")
    }

    ; 範例回傳（格式照 DevTools 抓到的，身分欄位已換成假值）
    static SampleResponse() {
        return '
        (
[
 {
  "vectors": [
   {
    "quests": [],
    "Title": "",
    "Chunk": "",
    "Source": "",
    "Dept": "",
    "Summary": "22 是一個偶數，介於 21 和 23 之間，常見的性質包括：\n\n- 因數：1, 2, 11, 22  \n- 質因數分解：22 = 2 × 11  \n- 在二進位中表示為：10110  \n\n如果你有特定想知道關於「22」的內容（例如數學性質、編碼、象徵意義等），可以再說明。",
    "user_content": [
     {
      "type": "text",
      "text": "22"
     }
    ],
    "API_BACK": "{\"content\":\"22 是一個偶數，介於 21 和 23 之間。\",\"exetime\":\"7\",\"InputToken\":\"81\",\"OutputToken\":\"114\",\"thread_id\":null}"
   }
  ],
  "sn": "000000",
  "user_ques": "22",
  "keyword": "",
  "iuser": "X00000",
  "nuser": "測試者",
  "ihospital": "00",
  "iposition": "0000",
  "idept": "0000",
  "g_docs": "[]",
  "txts": [],
  "images": []
 }
]
        )'
    }
}

; ------------------------------------------------------------
;  設定檔（自己解析，才能正確讀 UTF-8 中文）
; ------------------------------------------------------------
class Config {
    static Data := Map()

    static Load() {
        path := A_ScriptDir "\config.ini"
        if !FileExist(path)
            throw Error("找不到 config.ini：" path)
        Config.Data := Config.ParseIni(FileRead(path, "UTF-8"))
    }

    static ParseIni(text) {
        data := Map()
        sec := "_"
        data[sec] := Map()
        Loop Parse, text, "`n", "`r" {
            line := Trim(A_LoopField, " `t" Chr(0xFEFF))
            if (line = "")
                continue
            first := SubStr(line, 1, 1)
            if (first = ";" || first = "#")
                continue
            if RegExMatch(line, "^\[(.+)\]$", &m) {
                sec := Trim(m[1])
                if !data.Has(sec)
                    data[sec] := Map()
                continue
            }
            p := InStr(line, "=")
            if !p
                continue
            k := Trim(SubStr(line, 1, p - 1))
            v := Trim(SubStr(line, p + 1))
            if (q := InStr(v, " `;"))
                v := RTrim(SubStr(v, 1, q - 1))
            if (k != "")
                data[sec][k] := v
        }
        return data
    }

    static Get(sec, key, def := "") {
        if Config.Data.Has(sec) && Config.Data[sec].Has(key) && (Config.Data[sec][key] != "")
            return Config.Data[sec][key]
        return def
    }

    static Section(sec) {
        return Config.Data.Has(sec) ? Config.Data[sec] : Map()
    }
}

; ------------------------------------------------------------
;  HTTP（WinHttp，Windows 內建，不用安裝）
; ------------------------------------------------------------
class Http {
    static PostJson(url, jsonText) {
        whr := ComObject("WinHttp.WinHttpRequest.5.1")
        whr.Open("POST", url, false)
        t := Integer(Config.Get("server", "timeout_sec", 120)) * 1000
        whr.SetTimeouts(10000, 10000, 30000, t)
        proxy := Config.Get("server", "proxy", "")
        if (proxy != "")
            whr.SetProxy(2, proxy)
        if (Config.Get("server", "ignore_cert_errors", "0") = "1")
            whr.Option[4] := 0x3300
        whr.SetRequestHeader("Content-Type", "application/json; charset=utf-8")
        whr.SetRequestHeader("Accept", "application/json, text/plain, */*")
        for k, v in Config.Section("headers")
            whr.SetRequestHeader(k, v)
        whr.Send(Http.Utf8Bytes(jsonText))
        status := whr.Status
        text := Http.ReadBody(whr)
        if (status < 200 || status >= 300)
            throw Error("院內 AI 伺服器回應 HTTP " status "。前 300 字：`n" SubStr(text, 1, 300))
        return text
    }

    ; 字串 → UTF-8 位元組陣列（SAFEARRAY of VT_UI1）
    static Utf8Bytes(str) {
        n := StrPut(str, "UTF-8") - 1
        buf := Buffer(n + 1, 0)
        StrPut(str, buf, "UTF-8")
        arr := ComObjArray(0x11, n)
        pData := 0
        DllCall("oleaut32\SafeArrayAccessData", "ptr", ComObjValue(arr), "ptr*", &pData)
        DllCall("kernel32\RtlMoveMemory", "ptr", pData, "ptr", buf, "uptr", n)
        DllCall("oleaut32\SafeArrayUnaccessData", "ptr", ComObjValue(arr))
        return arr
    }

    ; 回傳一律當 UTF-8 解，失敗才用 WinHttp 自己的解碼
    static ReadBody(whr) {
        try {
            body := whr.ResponseBody
            n := body.MaxIndex() + 1
            if (n <= 0)
                return ""
            pData := 0
            DllCall("oleaut32\SafeArrayAccessData", "ptr", ComObjValue(body), "ptr*", &pData)
            text := StrGet(pData, n, "UTF-8")
            DllCall("oleaut32\SafeArrayUnaccessData", "ptr", ComObjValue(body))
            if (SubStr(text, 1, 1) = Chr(0xFEFF))
                text := SubStr(text, 2)
            return text
        }
        return whr.ResponseText
    }
}

; ------------------------------------------------------------
;  小型 JSON 解析與輸出
; ------------------------------------------------------------
class JsonRaw {
    __New(text) {
        this.Text := text
    }
}

class Json {
    static Parse(s) {
        pos := 1
        v := Json._Value(s, &pos)
        Json._Ws(s, &pos)
        if (pos <= StrLen(s))
            throw Error("JSON 結尾有多餘字元，位置 " pos)
        return v
    }

    static _Ws(s, &pos) {
        if RegExMatch(s, "\G[ \t\r\n]+", &m, pos)
            pos += StrLen(m[0])
    }

    static _Value(s, &pos) {
        Json._Ws(s, &pos)
        ch := SubStr(s, pos, 1)
        if (ch = "{")
            return Json._Object(s, &pos)
        if (ch = "[")
            return Json._Array(s, &pos)
        if (ch = '"')
            return Json._String(s, &pos)
        if (SubStr(s, pos, 4) == "true") {
            pos += 4
            return true
        }
        if (SubStr(s, pos, 5) == "false") {
            pos += 5
            return false
        }
        if (SubStr(s, pos, 4) == "null") {
            pos += 4
            return ""
        }
        if RegExMatch(s, "\G-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?", &m, pos) {
            pos += StrLen(m[0])
            try {
                return Number(m[0])
            } catch {
                return m[0]
            }
        }
        throw Error("JSON 格式錯誤，位置 " pos "：" SubStr(s, pos, 20))
    }

    static _Object(s, &pos) {
        obj := Map()
        pos += 1
        Json._Ws(s, &pos)
        if (SubStr(s, pos, 1) = "}") {
            pos += 1
            return obj
        }
        Loop {
            Json._Ws(s, &pos)
            if (SubStr(s, pos, 1) != '"')
                throw Error("JSON 物件的鍵格式錯誤，位置 " pos)
            key := Json._String(s, &pos)
            Json._Ws(s, &pos)
            if (SubStr(s, pos, 1) != ":")
                throw Error("JSON 少了冒號，位置 " pos)
            pos += 1
            obj[key] := Json._Value(s, &pos)
            Json._Ws(s, &pos)
            ch := SubStr(s, pos, 1)
            pos += 1
            if (ch = "}")
                return obj
            if (ch != ",")
                throw Error("JSON 物件格式錯誤，位置 " (pos - 1))
        }
    }

    static _Array(s, &pos) {
        arr := []
        pos += 1
        Json._Ws(s, &pos)
        if (SubStr(s, pos, 1) = "]") {
            pos += 1
            return arr
        }
        Loop {
            arr.Push(Json._Value(s, &pos))
            Json._Ws(s, &pos)
            ch := SubStr(s, pos, 1)
            pos += 1
            if (ch = "]")
                return arr
            if (ch != ",")
                throw Error("JSON 陣列格式錯誤，位置 " (pos - 1))
        }
    }

    static _String(s, &pos) {
        pos += 1   ; 跳過開頭的 "
        out := ""
        len := StrLen(s)
        Loop {
            if RegExMatch(s, '\G[^"\\]+', &m, pos) {
                out .= m[0]
                pos += StrLen(m[0])
            }
            if (pos > len)
                throw Error("JSON 字串沒有結尾")
            ch := SubStr(s, pos, 1)
            if (ch = '"') {
                pos += 1
                return out
            }
            ; 這裡 ch 是反斜線
            esc := SubStr(s, pos + 1, 1)
            switch esc, true {
                case '"': out .= '"'
                case "\": out .= "\"
                case "/": out .= "/"
                case "b": out .= Chr(8)
                case "f": out .= Chr(12)
                case "n": out .= "`n"
                case "r": out .= "`r"
                case "t": out .= "`t"
                case "u":
                    code := Integer("0x" SubStr(s, pos + 2, 4))
                    pos += 4
                    if (code >= 0xD800 && code <= 0xDBFF && SubStr(s, pos + 2, 2) == "\u") {
                        low := Integer("0x" SubStr(s, pos + 4, 4))
                        if (low >= 0xDC00 && low <= 0xDFFF) {
                            code := 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00)
                            pos += 6
                        }
                    }
                    out .= Chr(code)
                default:
                    throw Error("JSON 跳脫字元錯誤，位置 " pos)
            }
            pos += 2
        }
    }

    static Stringify(v) {
        if (v is JsonRaw)
            return v.Text
        if (v is Map) {
            out := ""
            for k, val in v
                out .= (out = "" ? "" : ",") Json.Quote(String(k)) ":" Json.Stringify(val)
            return "{" out "}"
        }
        if (v is Array) {
            out := ""
            for val in v
                out .= (A_Index = 1 ? "" : ",") Json.Stringify(val)
            return "[" out "]"
        }
        if (v is Integer) || (v is Float)
            return String(v)
        return Json.Quote(String(v))
    }

    static Quote(s) {
        s := StrReplace(s, "\", "\\")
        s := StrReplace(s, '"', '\"')
        s := StrReplace(s, "`r", "\r")
        s := StrReplace(s, "`n", "\n")
        s := StrReplace(s, "`t", "\t")
        Loop 31 {
            c := Chr(A_Index)
            if InStr(s, c)
                s := StrReplace(s, c, Format("\u{:04X}", A_Index))
        }
        return '"' s '"'
    }
}
