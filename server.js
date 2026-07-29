const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DB_FILE = path.join(__dirname, 'database.json');

// دالة لجلب البيانات من الملف الدائم
function loadData() {
    if (!fs.existsSync(DB_FILE)) {
        return {
            "group1": { name: "قراءة وكتابة", locked: false, users: [], messages: [] },
            "group2": { name: "غير متعلم", locked: false, users: [], messages: [] },
            "group3": { name: "عازب شهادة", locked: false, users: [], messages: [] },
            "group4": { name: "متزوج شهادة", locked: false, users: [], messages: [] }
        };
    }
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

// دالة لحفظ البيانات في الملف الدائم
function saveData(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

let groups = loadData();

// تسجيل دخول الزبون وحفظ بياناته بشكل دائم
app.post('/api/join', (req, res) => {
    const { fullName, phone, groupId } = req.body;
    if (!fullName || !phone || !groups[groupId]) {
        return res.status(400).json({ success: false, message: "بيانات غير مكتملة" });
    }
    
    groups = loadData(); // تحديث من الملف
    const newUser = { fullName, phone, id: Date.now().toString() };
    groups[groupId].users.push(newUser);
    saveData(groups); // حفظ دائم
    
    res.json({ success: true, user: newUser, groupName: groups[groupId].name, locked: groups[groupId].locked });
});

// لوحة التحكم: جلب المجموعات والزبائن وتاريخ الرسائل
app.get('/api/admin/groups', (req, res) => {
    res.json(loadData());
});

// إدارة الـ WebSockets للمحادثة الفورية والردود
io.on('connection', (socket) => {
    socket.on('joinRoom', ({ groupId, user }) => {
        socket.join(groupId);
        // إرسال الرسائل السابقة للزبون عند دخوله ليرى ما كُتب قبله
        const currentData = loadData();
        if (currentData[groupId]) {
            socket.emit('previousMessages', currentData[groupId].messages);
        }
    });

    // إرسال واستقبال الرسائل (من الزبون أو المشرف)
    socket.on('sendMessage', (data) => {
        groups = loadData();
        const group = groups[data.groupId];
        
        if (group.locked && data.sender !== 'المشرف') {
            return; // منع الزبون من الإرسال إذا كانت مغلقة
        }
        
        const msgObj = { sender: data.sender, text: data.text, time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) };
        group.messages.push(msgObj);
        saveData(groups); // حفظ دائم للرسالة
        
        io.to(data.groupId).emit('newMessage', msgObj);
    });

    // قفل وفتح المجموعة من الإدارة
    socket.on('toggleLock', ({ groupId, locked }) => {
        groups = loadData();
        if (groups[groupId]) {
            groups[groupId].locked = locked;
            saveData(groups);
            io.to(groupId).emit('groupLockStatus', { locked });
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`السيرفر يعمل بنجاح على المنفذ ${PORT}`));

