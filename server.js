const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// 정적 파일 제공 (HTML, CSS 등)
app.use(express.static(path.join(__dirname, 'public')));

// 데이터 저장소 (메모리)
let serverState = {
    config: [
        { id: 'host', label: '주최 기관 (Host)', repName: '대표자 성명' },
        { id: 'guest', label: '참여 기관 (Guest)', repName: '대표자 성명' }
    ],
    signatures: {}, // { 'host': [stroke1, stroke2...], ... }
    logos: {}       // { 'host': 'base64...' }
};

io.on('connection', (socket) => {
    // 1. 처음 접속 시 현재 상태 전송
    socket.emit('init_state', serverState);

    // 2. 설정 변경
    socket.on('update_config', (newConfig) => {
        serverState.config = newConfig;
        io.emit('config_updated', newConfig);
    });

    // 3. 실시간 그리기
    socket.on('draw_begin', (data) => {
        // data: { id: 'host', point: {x,y} }
        socket.broadcast.emit('remote_draw_begin', data);

        if (!serverState.signatures[data.id]) serverState.signatures[data.id] = [];
        serverState.signatures[data.id].push({ type: 'begin', point: data.point });
    });

    socket.on('draw_move', (data) => {
        socket.broadcast.emit('remote_draw_move', data);

        if (serverState.signatures[data.id]) {
            serverState.signatures[data.id].push({ type: 'move', point: data.point });
        }
    });

    socket.on('draw_end', (data) => {
        socket.broadcast.emit('remote_draw_end', data);

        if (serverState.signatures[data.id]) {
            serverState.signatures[data.id].push({ type: 'end' });
        }
    });

    // 4. 지우기
    socket.on('clear_signature', (data) => {
        delete serverState.signatures[data.id];
        io.emit('remote_clear', data);
    });

    // 5. 로고 저장
    socket.on('save_logo', (data) => {
        serverState.logos[data.id] = data.image;
        io.emit('logo_updated', data);
    });

    // 6. 전체 초기화 (Reset All)
    socket.on('reset_all', () => {
        serverState = {
            config: [
                { id: 'host', label: '주최 기관 (Host)', repName: '대표자 성명' },
                { id: 'guest', label: '참여 기관 (Guest)', repName: '대표자 성명' }
            ],
            signatures: {},
            logos: {}
        };
        io.emit('init_state', serverState);
    });

    // 7. 전체 상태 복원 (JSON Import)
    socket.on('restore_full_state', (newState) => {
        // 유효성 검사 (간단히)
        if (newState && newState.config) {
            serverState = newState;
            io.emit('init_state', serverState); // 모든 클라이언트에 전파
        }
    });

    // 8. 내보내기용 데이터 요청
    socket.on('request_export', () => {
        socket.emit('export_data', serverState);
    });
});

// 포트 설정 (3000번)
// 포트 설정 (환경 변수 또는 3000)
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
