/**
 * Internationalization (i18n) Dictionary
 * Complete bilingual support: Thai (ภาษาไทย) and English.
 * Matches Standard Thai/English terminology with zero mixed-language leaks.
 */

export const i18n = {
  currentLang: 'th', // Default to Thai

  translations: {
    th: {
      appName: 'Flowchart Simulator',
      appSubtitle: 'โปรแกรมจำลองการทำงานของผังงานบนเว็บ',
      pageTitle: 'Flowchart Simulator - โปรแกรมจำลองการทำงานของผังงาน',

      // Navbar Actions & Tooltips
      run: 'รัน (F5)',
      step: 'ทีละขั้นตอน (F10)',
      pause: 'หยุดชั่วคราว',
      stop: 'รีเซ็ต (หยุด)',
      speed: 'ความเร็ว:',
      slow: 'ช้า',
      medium: 'ปานกลาง',
      fast: 'เร็ว',
      new: 'สร้างใหม่',
      open: 'เปิดไฟล์',
      save: 'บันทึก',
      exportImg: 'ส่งออกรูปภาพ',
      presets: 'ตัวอย่างผังงาน',
      help: 'คู่มือใช้งาน',
      theme: 'เปลี่ยนธีม',
      lang: 'ภาษา',
      navCanvas: 'ผังงาน',

      tipRun: 'รันโปรแกรม (F5)',
      tipStep: 'ทำงานทีละขั้นตอน (F10)',
      tipPause: 'หยุดการทำงานชั่วคราว',
      tipStop: 'รีเซ็ตและหยุดการทำงาน',
      tipPresets: 'เปิดตัวอย่างผังงานสำเร็จรูป',
      tipNew: 'สร้างผังงานใหม่',
      tipOpen: 'เปิดไฟล์ผังงาน (.json)',
      tipSave: 'บันทึกผังงาน (.json)',
      tipExport: 'ส่งออกผังงานเป็นรูปภาพ PNG',
      tipLang: 'สลับภาษา (ไทย / อังกฤษ)',
      tipTheme: 'เปลี่ยนธีม (สว่าง / มืด)',
      tipHelp: 'คู่มือการใช้งาน',
      tipZoomIn: 'ซูมเข้า (+)',
      tipZoomOut: 'ซูมออก (-)',
      tipZoomFit: 'ปรับขนาดพอดีหน้าจอ',
      tipZoomReset: 'รีเซ็ตมุมมอง',
      tipCopyConsole: 'คัดลอกข้อความในคอนโซล',
      tipSendInput: 'ส่งข้อมูล',
      tipCopyCode: 'คัดลอกโค้ด',
      tipDownloadCode: 'ดาวน์โหลดไฟล์โค้ด',
      tipExportSvg: 'ส่งออกผังงานเป็นไฟล์เวกเตอร์ SVG',
      exportSvg: 'ส่งออก SVG',
      exportSvgSuccess: 'ส่งออกไฟล์ SVG เรียบร้อยแล้ว',
      tabRuntime: 'เต่า / ไฟล์',
      turtleTitle: 'กระดานกราฟิกเต่า (Turtle Canvas)',
      filesTitle: 'ระบบไฟล์จำลอง (Virtual Files)',
      noVirtualFiles: 'ยังไม่มีไฟล์ในระบบจำลอง (จะแสดงอัตโนมัติเมื่อใช้คำสั่ง เปิด/เขียนไฟล์)',
      addFunction: '+ ฟังก์ชัน',
      mainTab: 'หลัก',
      newFunctionTitle: 'สร้างฟังก์ชันย่อยใหม่ (Subroutine)',
      fnCreated: 'สร้างฟังก์ชัน "{name}" เรียบร้อยแล้ว',
      fnDeleted: 'ลบฟังก์ชัน "{name}" เรียบร้อยแล้ว',
      tipPaste: 'วางสัญลักษณ์',
      tipUndo: 'เลิกทำ (Ctrl+Z)',
      tipRedo: 'ทำซ้ำ (Ctrl+Y)',
      tipMoreMenu: 'เมนูเพิ่มเติม',
      undo: 'เลิกทำ',
      redo: 'ทำซ้ำ',
      toastUndone: 'เลิกทำเรียบร้อยแล้ว',
      toastRedone: 'ทำซ้ำเรียบร้อยแล้ว',
      toastCodeDownloaded: 'ดาวน์โหลดไฟล์โค้ดเรียบร้อยแล้ว',

      // Sidebar Panels
      variables: 'ตัวแปร',
      console: 'คอนโซล',
      consoleHeader: 'คอนโซล',
      codeView: 'แปลงเป็นโค้ด',
      langPseudocode: 'รหัสเทียม',
      noVars: 'ยังไม่มีตัวแปรที่ถูกประกาศ',
      varName: 'ชื่อตัวแปร',
      varType: 'ชนิดข้อมูล',
      varValue: 'ค่าปัจจุบัน',
      unassigned: 'ยังไม่กำหนดค่า',
      boolTrue: 'จริง',
      boolFalse: 'เท็จ',
      consolePlaceholder: 'พิมพ์คำตอบแล้วกด Enter หรือปุ่ม ⬆...',
      send: 'ส่ง',
      clearConsole: 'ล้างหน้าจอ',
      readyStatus: 'พร้อมทำงาน',
      runningStatus: 'กำลังทำงาน...',
      finishedStatus: 'โปรแกรมทำงานเสร็จสิ้น',
      consoleWelcome: 'โปรแกรมจำลองผังงาน [พร้อมทำงาน]',
      waitingPrompt: 'กรุณาป้อนข้อมูลสำหรับตัวแปร',

      // Data Types (Thai)
      typeInteger: 'จำนวนเต็ม',
      typeReal: 'จำนวนจริง',
      typeString: 'ข้อความ',
      typeBoolean: 'บูลีน',
      typeArray: 'อาร์เรย์',

      // Flowchart Canvas Node Labels (Thai)
      nodeMain: 'เริ่มต้น',
      nodeEnd: 'สิ้นสุด',
      nodeAssign: '',
      nodeInput: 'ข้อมูลเข้า',
      nodeOutput: 'ข้อมูลออก',
      nodeCall: 'เรียก',
      nodeForward: 'วิ่งไปข้างหน้า',
      nodeTurn: 'เปลี่ยน',
      nodeClear: 'ล้าง',
      nodeHome: 'บ้าน',
      nodePen: 'ปากกา',
      penUp: 'ยกขึ้น',
      penDown: 'วางลง',
      nodeRead: 'อ่าน',
      nodeWrite: 'เขียน',
      nodeOpen: 'เปิด',
      nodeClose: 'ปิด',
      branchTrue: 'จริง',
      branchFalse: 'เท็จ',
      branchNext: 'ถัดไป',
      branchDone: 'สิ้นสุด',
      branchLoop: 'วนซ้ำ',

      // Shape Names (Thai)
      shapeComment: 'ข้อคิดเห็น',
      shapeBreakpoint: 'จุดพัก',
      shapeInput: 'ข้อมูลเข้า',
      shapeOutput: 'ข้อมูลออก',
      shapeDeclare: 'ประกาศ',
      shapeAssign: 'กำหนด',
      shapeIf: 'ถ้า',
      shapeCall: 'เรียก',
      shapeWhile: 'ระหว่าง',
      shapeFor: 'สำหรับ',
      shapeDo: 'ทำ',
      shapeForward: 'วิ่งไปข้างหน้า',
      shapeTurn: 'เปลี่ยน',
      shapeClear: 'ล้าง',
      shapeHome: 'บ้าน',
      shapePen: 'ปากกา',
      shapeRead: 'อ่าน',
      shapeWrite: 'เขียน',
      shapeOpen: 'เปิด',
      shapeClose: 'ปิด',

      // Popup Sections & Headers (Thai)
      secClipboard: 'คลิปบอร์ด',
      secMiscellaneous: 'เบ็ดเตล็ด',
      secStatement: 'คำสั่ง',
      secInputOutput: 'ข้อมูลเข้า / ข้อมูลออก',
      secVariables: 'ตัวแปร',
      secControl: 'ควบคุม',
      secLooping: 'การวน',
      secTurtle: 'กราฟิกเต่า',
      secFiles: 'ไฟล์',

      // Modals General
      addShapeTitle: 'เลือกสัญลักษณ์ที่ต้องการเพิ่ม',
      editNodeTitle: 'แก้ไขสัญลักษณ์',
      deleteNode: 'ลบสัญลักษณ์',
      cancel: 'ยกเลิก',
      ok: 'ตกลง',
      close: 'ปิด',
      helpClose: 'เข้าใจแล้ว',
      copy: 'คัดลอก',
      copied: 'คัดลอกเรียบร้อยแล้ว',
      confirmTitle: 'ผังงาน',
      errorTitle: 'พบข้อผิดพลาดในการทำงาน',
      errorPrefix: 'ข้อผิดพลาด',

      // Alerts & Notifications
      confirmNew: 'คุณต้องการสร้างผังงานใหม่หรือไม่? งานปัจจุบันที่ยังไม่ได้บันทึกจะหายไป',
      toastNewCreated: 'สร้างผังงานใหม่เรียบร้อยแล้ว',
      savedSuccess: 'บันทึกไฟล์ผังงานเรียบร้อยแล้ว',
      importedSuccess: 'เปิดไฟล์ผังงานเรียบร้อยแล้ว',
      importError: 'รูปแบบไฟล์ผังงานไม่ถูกต้อง',
      exportSuccess: 'ส่งออกรูปภาพเรียบร้อยแล้ว',
      exportFailed: 'ส่งออกรูปภาพไม่สำเร็จ',
      runFinished: '--- โปรแกรมทำงานเสร็จสิ้น ---',
      waitingInput: 'กำลังรอการป้อนข้อมูล...',
      toastSaved: 'บันทึกการแก้ไขเรียบร้อยแล้ว',
      toastDeleted: 'ลบสัญลักษณ์เรียบร้อยแล้ว',
      toastInserted: 'เพิ่มสัญลักษณ์ "{shape}" เรียบร้อยแล้ว (คลิกที่สัญลักษณ์เพื่อแก้ไข)',
      toastBreakpointSet: 'สลับสถานะจุดพักเรียบร้อยแล้ว',
      toastBreakpointTip: 'คลิกที่จุดด้านซ้ายของสัญลักษณ์บนผังงานเพื่อเปิด/ปิดจุดพัก',
      toastPresetLoaded: 'โหลดตัวอย่าง "{name}" เรียบร้อยแล้ว',
      toastLangSwitched: 'เปลี่ยนเป็นภาษาไทยเรียบร้อยแล้ว',

      // Help Modal Content
      helpTitle: 'คู่มือการใช้งานโปรแกรมจำลองผังงาน',
      helpIntro: 'ยินดีต้อนรับสู่โปรแกรมจำลองผังงานสำหรับสร้าง แก้ไข และทดสอบการทำงานของผังงานแบบโต้ตอบได้ รองรับทั้งคอมพิวเตอร์ แท็บเล็ต และสมาร์ทโฟน',
      helpTips: 'คำแนะนำการใช้งาน:',
      helpTip1: '• คลิกที่เส้นลูกศรเชื่อมต่อระหว่างสัญลักษณ์เพื่อแทรกสัญลักษณ์ใหม่',
      helpTip2: '• คลิกที่สัญลักษณ์ใดๆ บนผังงานเพื่อแก้ไขคุณสมบัติหรือลบออก',
      helpTip3: '• คลิกด้านซ้ายของสัญลักษณ์เพื่อตั้งค่าจุดพักสำหรับการตรวจสอบทีละขั้น',
      helpTip4: '• กดปุ่ม รัน (F5) หรือ ทีละขั้นตอน (F10) เพื่อดูผลการทำงานและค่าตัวแปรแบบเรียลไทม์',
      helpTip5: '• สามารถแปลงผังงานเป็นโค้ดภาษา Python, JavaScript, C++, Java, C# และรหัสเทียมได้ที่แท็บ "แปลงเป็นโค้ด"',
      helpTip6: '• รองรับการเลื่อนและซูมผังงานด้วยลูกกลิ้งเมาส์ การลาก หรือการจีบ 2 นิ้วบนหน้าจอสัมผัส',
      devCredit: 'พัฒนาโดย ครูปณิฏฐา บุญยงค์ • วิทยาศาสตร์และเทคโนโลยี',
      devAboutLabel: 'ผู้พัฒนาระบบ',
      devAboutName: 'ครูปณิฏฐา บุญยงค์',
      devAboutSub: 'วิทยาศาสตร์และเทคโนโลยี • Flowchart Simulator v2.0'
    },

    en: {
      appName: 'Flowchart Simulator',
      appSubtitle: 'Web-based Interactive Flowchart Simulator',
      pageTitle: 'Flowchart Simulator - Interactive Flowchart Runner',

      // Navbar Actions & Tooltips
      run: 'Run (F5)',
      step: 'Step (F10)',
      pause: 'Pause',
      stop: 'Reset (Stop)',
      speed: 'Speed:',
      slow: 'Slow',
      medium: 'Medium',
      fast: 'Fast',
      new: 'New',
      open: 'Open',
      save: 'Save',
      exportImg: 'Export Image',
      presets: 'Examples',
      help: 'Help',
      theme: 'Theme',
      lang: 'Language',
      navCanvas: 'Flowchart',

      tipRun: 'Run Program (F5)',
      tipStep: 'Step Execution (F10)',
      tipPause: 'Pause Execution',
      tipStop: 'Reset and Stop',
      tipPresets: 'Open Flowchart Examples',
      tipNew: 'Create New Flowchart',
      tipOpen: 'Open Flowchart File (.json)',
      tipSave: 'Save Flowchart File (.json)',
      tipExport: 'Export Flowchart as PNG',
      tipLang: 'Switch Language (TH / EN)',
      tipTheme: 'Toggle Theme (Light / Dark)',
      tipHelp: 'User Guide',
      tipZoomIn: 'Zoom In (+)',
      tipZoomOut: 'Zoom Out (-)',
      tipZoomFit: 'Fit to Screen',
      tipZoomReset: 'Reset View',
      tipCopyConsole: 'Copy Console Output',
      tipSendInput: 'Submit Input',
      tipCopyCode: 'Copy Source Code',
      tipDownloadCode: 'Download Source File',
      tipExportSvg: 'Export Flowchart as Vector SVG',
      exportSvg: 'Export SVG',
      exportSvgSuccess: 'Exported SVG vector successfully',
      tabRuntime: 'Turtle / Files',
      turtleTitle: 'Turtle Graphics Canvas',
      filesTitle: 'Virtual File System',
      noVirtualFiles: 'No virtual files yet (files appear automatically when Open/Write runs)',
      addFunction: '+ Function',
      mainTab: 'Main',
      newFunctionTitle: 'Create New Subroutine / Function',
      fnCreated: 'Created function "{name}"',
      fnDeleted: 'Deleted function "{name}"',
      tipPaste: 'Paste Shape',
      tipUndo: 'Undo (Ctrl+Z)',
      tipRedo: 'Redo (Ctrl+Y)',
      tipMoreMenu: 'More Actions',
      undo: 'Undo',
      redo: 'Redo',
      toastUndone: 'Undone',
      toastRedone: 'Redone',
      toastCodeDownloaded: 'Source code downloaded',

      // Sidebar Panels
      variables: 'Variables',
      console: 'Console',
      consoleHeader: 'Console',
      codeView: 'Source Code',
      langPseudocode: 'Pseudocode',
      noVars: 'No variables declared yet',
      varName: 'Variable',
      varType: 'Type',
      varValue: 'Current Value',
      unassigned: 'unassigned',
      boolTrue: 'true',
      boolFalse: 'false',
      consolePlaceholder: 'Type input and press Enter or ⬆ button...',
      send: 'Send',
      clearConsole: 'Clear',
      readyStatus: 'Ready',
      runningStatus: 'Running...',
      finishedStatus: 'Program execution complete',
      consoleWelcome: 'Flowchart Simulator [Ready]',
      waitingPrompt: 'Please enter a value for',

      // Data Types
      typeInteger: 'Integer',
      typeReal: 'Real',
      typeString: 'String',
      typeBoolean: 'Boolean',
      typeArray: 'Array',

      // Flowchart Canvas Node Labels
      nodeMain: 'Start',
      nodeEnd: 'Stop',
      nodeAssign: '',
      nodeInput: 'Input',
      nodeOutput: 'Output',
      nodeCall: 'Call',
      nodeForward: 'Forward',
      nodeTurn: 'Turn',
      nodeClear: 'Clear',
      nodeHome: 'Home',
      nodePen: 'Pen',
      penUp: 'Up',
      penDown: 'Down',
      nodeRead: 'Read',
      nodeWrite: 'Write',
      nodeOpen: 'Open',
      nodeClose: 'Close',
      branchTrue: 'True',
      branchFalse: 'False',
      branchNext: 'Next',
      branchDone: 'Done',
      branchLoop: 'Loop',

      // Shape Names
      shapeComment: 'Comment',
      shapeBreakpoint: 'Breakpoint',
      shapeInput: 'Input',
      shapeOutput: 'Output',
      shapeDeclare: 'Declare',
      shapeAssign: 'Assign',
      shapeIf: 'If',
      shapeCall: 'Call',
      shapeWhile: 'While',
      shapeFor: 'For',
      shapeDo: 'Do',
      shapeForward: 'Forward',
      shapeTurn: 'Turn',
      shapeClear: 'Clear',
      shapeHome: 'Home',
      shapePen: 'Pen',
      shapeRead: 'Read',
      shapeWrite: 'Write',
      shapeOpen: 'Open',
      shapeClose: 'Close',

      // Popup Sections & Headers
      secClipboard: 'Clipboard',
      secMiscellaneous: 'Miscellaneous',
      secStatement: 'Statement',
      secInputOutput: 'Input / Output',
      secVariables: 'Variables',
      secControl: 'Control',
      secLooping: 'Looping',
      secTurtle: 'Turtle Graphics',
      secFiles: 'Files',

      // Modals General
      addShapeTitle: 'Select Shape to Insert',
      editNodeTitle: 'Edit Shape Properties',
      deleteNode: 'Delete',
      cancel: 'Cancel',
      ok: 'OK',
      close: 'Close',
      helpClose: 'Got it',
      copy: 'Copy',
      copied: 'Copied to clipboard',
      confirmTitle: 'Flowchart Simulator',
      errorTitle: 'Runtime Error',
      errorPrefix: 'Error',

      // Alerts & Notifications
      confirmNew: 'Create a new flowchart? Any unsaved changes will be lost.',
      toastNewCreated: 'Created new flowchart',
      savedSuccess: 'Flowchart saved successfully',
      importedSuccess: 'Flowchart loaded successfully',
      importError: 'Invalid flowchart file format',
      exportSuccess: 'Exported PNG image successfully',
      exportFailed: 'Failed to export PNG image',
      runFinished: '--- Program execution finished ---',
      waitingInput: 'Waiting for user input...',
      toastSaved: 'Changes saved',
      toastDeleted: 'Shape deleted',
      toastInserted: 'Added "{shape}" shape (click the shape to edit)',
      toastBreakpointSet: 'Breakpoint toggled',
      toastBreakpointTip: 'Click the left side of any shape to toggle a breakpoint',
      toastPresetLoaded: 'Loaded example "{name}"',
      toastLangSwitched: 'Switched to English',

      // Help Modal Content
      helpTitle: 'Flowchart Simulator Guide',
      helpIntro: 'Welcome to Flowchart Simulator, an interactive web application for building, editing, and running flowcharts across desktop, tablet, and mobile devices.',
      helpTips: 'Quick Tips:',
      helpTip1: '• Click any connecting arrow between shapes to insert a new flowchart symbol.',
      helpTip2: '• Click any shape on the canvas to edit its properties or delete it.',
      helpTip3: '• Click the left edge of a shape to toggle a breakpoint for step-by-step debugging.',
      helpTip4: '• Press Run (F5) or Step (F10) to watch execution flow and live variable values.',
      helpTip5: '• View generated code in Python, JavaScript, C++, Java, C#, and Pseudocode under the Source Code tab.',
      helpTip6: '• Pan and zoom smoothly using your mouse wheel, drag gestures, or two-finger pinch on touchscreens.',
      devCredit: 'Developed by Teacher PANITTHA BOONYONG • Computer Science',
      devAboutLabel: 'Developer',
      devAboutName: 'Teacher PANITTHA BOONYONG',
      devAboutSub: 'Computer Science • Flowchart Simulator v2.0'
    }
  },

  t(key) {
    const langObj = this.translations[this.currentLang] || this.translations['th'];
    return langObj[key] !== undefined ? langObj[key] : key;
  },

  typeLabel(varType) {
    const map = {
      Integer: 'typeInteger',
      Real: 'typeReal',
      String: 'typeString',
      Boolean: 'typeBoolean'
    };
    return map[varType] ? this.t(map[varType]) : varType;
  },

  shapeLabel(shapeType) {
    const key = 'shape' + shapeType.charAt(0).toUpperCase() + shapeType.slice(1);
    return this.t(key);
  },

  setLang(lang) {
    if (this.translations[lang]) {
      this.currentLang = lang;
      document.documentElement.lang = lang;
      this.updateDOM();
    }
  },

  updateDOM() {
    document.title = this.t('pageTitle');

    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      el.textContent = this.t(key);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      el.placeholder = this.t(key);
    });

    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      el.title = this.t(key);
    });
  }
};
