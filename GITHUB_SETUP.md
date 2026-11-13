# 🚀 ขั้นตอนการอัปโหลดโค้ดขึ้น GitHub (Upload Code to GitHub)

คู่มือนี้แนะนำวิธีการอัปโหลดโปรเจกต์ **SmartSchedule** ขึ้นสู่ GitHub Repository ของคุณ

---

## ⚡ วิธีที่ 1: ใช้สคริปต์อัตโนมัติ (Automated Script)

เราได้เตรียมสคริปต์ช่วยอัปโหลดโค้ดไว้ให้เรียบร้อยแล้ว:

### สำหรับ Windows (ดับเบิลคลิก หรือรันผ่าน Command Prompt):
1. ดับเบิลคลิกไฟล์ **`push_to_github.bat`**
2. ใส่ URL ของ GitHub Repository ของคุณ เช่น:
   ```text
   https://github.com/your-username/smart-schedule.git
   ```
3. โปรแกรมจะทำการสร้าง Git, แอดไฟล์, คอมมิต และ Push ขึ้น GitHub ให้อัตโนมัติ

### สำหรับ PowerShell:
```powershell
.\push_to_github.ps1
```

---

## 🛠️ วิธีที่ 2: รันคำสั่ง Git ด้วยตนเอง (Manual Git Commands)

หากต้องการรันคำสั่งด้วยตนเองใน Terminal / Command Prompt / PowerShell ให้ทำตามขั้นตอนดังนี้:

### ขั้นตอนที่ 1: สร้าง Repository ใหม่บน GitHub
1. ไปที่ [GitHub: New Repository](https://github.com/new)
2. ตั้งชื่อ Repository เช่น `SmartSchedule` หรือ `timetable-scheduler`
3. เลือกระดับการเข้าถึง (Public หรือ Private)
4. **ไม่ต้องติ๊ก** "Add a README file" หรือ ".gitignore" (เพราะในโปรเจกต์มีเตรียมไว้แล้ว)
5. คลิกปุ่ม **"Create repository"** แล้วคัดลอก URL ของ Repository มา

### ขั้นตอนที่ 2: จัดการ .git และตั้งค่าโปรเจกต์
เปิด Terminal ในโฟลเดอร์โปรเจกต์:

```bash
# หากมีไฟล์ .git เดิมที่ชี้ไปยัง submodule ให้ลบออกก่อน เพื่อสร้างเป็น standalone repo
# (สำหรับ PowerShell)
Remove-Item -Force .git -ErrorAction SilentlyContinue

# สร้าง Git repository ใหม่
git init -b main
```

### ขั้นตอนที่ 3: สเตจและคอมมิตโค้ด
```bash
# ตรวจสอบสถานะไฟล์ (node_modules จะถูกละเว้นโดยอัตโนมัติผ่าน .gitignore)
git status

# สเตจไฟล์ทั้งหมด
git add .

# บันทึกคอมมิต
git commit -m "feat: Complete SmartSchedule Automated Timetable Scheduler (Phases 1-6)"
```

### ขั้นตอนที่ 4: เชื่อมต่อ Remote และ Push ขึ้น GitHub
```bash
# เชื่อมต่อไปยัง GitHub Repository ของคุณ (เปลี่ยน URL เป็นของคุณ)
git remote add origin https://github.com/your-username/your-repo-name.git

# ตั้งชื่อ branch เป็น main
git branch -M main

# อัปโหลดโค้ดขึ้นสู่ GitHub
git push -u origin main
```

> [!TIP]
> หากปลายทางบน GitHub มีไฟล์อยู่แล้ว (เช่น เผลอสร้าง README ไว้) ให้ใช้คำสั่งบังคับ push:
> ```bash
> git push -u origin main --force
> ```

---

## 📁 ไฟล์ที่เกี่ยวข้องกับการอัปโหลดขึ้น GitHub ในโปรเจกต์นี้

1. **[.gitignore](file:///d:/University/university-coursework/year-2/term-1/ENE230/group-project/.gitignore)**:
   - ป้องกันไม่ให้โฟลเดอร์ `node_modules/` ขนาดใหญ่, log files, และไฟล์ขยะของระบบปฏิบัติการถูก push ขึ้น GitHub
2. **[.github/workflows/ci.yml](file:///d:/University/university-coursework/year-2/term-1/ENE230/group-project/.github/workflows/ci.yml)**:
   - GitHub Actions CI ทำหน้าที่รัน `npm test` ตรวจสอบโค้ดบน Node.js 18, 20, และ 22 อัตโนมัติทุกครั้งที่มีการ Push หรือสร้าง Pull Request
3. **[push_to_github.bat](file:///d:/University/university-coursework/year-2/term-1/ENE230/group-project/push_to_github.bat)**:
   - สคริปต์ Batch รันได้ด้วยการดับเบิลคลิกบน Windows
4. **[push_to_github.ps1](file:///d:/University/university-coursework/year-2/term-1/ENE230/group-project/push_to_github.ps1)**:
   - สคริปต์ PowerShell สำหรับสาย Command Line
