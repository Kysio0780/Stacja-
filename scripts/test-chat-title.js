'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const list = { innerHTML: '' };
const badge = {
    classList: {
        add() {},
        remove() {}
    }
};
const context = {
    window: {},
    document: {
        addEventListener() {},
        getElementById(id) {
            return id === 'wiadomosci-lista-container' ? list : badge;
        }
    },
    currentUserData: { uid: 'user-1', imie: 'User', rola: 'employee' },
    db: {},
    collection() {},
    getDocs: async () => ({
        docs: [
            {
                id: 'initial',
                data: () => ({
                    nadawcaId: 'user-2',
                    nadawca: 'Alice',
                    odbiorcyIds: ['user-1'],
                    odbiorcy: ['User'],
                    watekId: 'thread-1',
                    temat: 'Temat rozmowy',
                    data: '2026-12-01T10:00:00.000Z',
                    timestamp: 1
                })
            },
            {
                id: 'reply',
                data: () => ({
                    nadawcaId: 'user-1',
                    nadawca: 'User',
                    odbiorcyIds: ['user-2'],
                    odbiorcy: ['Alice'],
                    watekId: 'thread-1',
                    temat: 'Temat rozmowy',
                    data: '2026-12-02T10:00:00.000Z',
                    timestamp: 2
                })
            }
        ]
    }),
    szkieletListy: () => '',
    pustyStan: () => '',
    formatujDateCzasDoWyswietlenia: () => '',
    ucieczkaHtml: value => String(value),
    ucieczkaJs: value => String(value)
};

vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'js', 'modules', 'wiadomosci.js'), 'utf8'),
    context
);

context.window.zaladujWiadomosci().then(() => {
    assert.match(list.innerHTML, /window\.otworzCzat\('thread-1', 'Temat rozmowy'\)/);
    console.log('Chat title regression test passed.');
}).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
