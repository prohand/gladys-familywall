import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { FAMILY_OVERVIEW_WIDGET, OVERVIEW_ACTIONS } from '../src/widgets.js';
import { TEXTS } from '../src/i18n.js';
import { SHOPPING_LIST_ID, TODO_LIST_ID } from './helpers/fake-familywall.js';
import { setup } from './helpers/setup.js';

const getContent = async (gladys, options = {}) => {
  const ack = await gladys.fake.widgetGet(FAMILY_OVERVIEW_WIDGET, options);
  assert.equal(ack.success, true, ack.error);
  return ack.data.content;
};

const findAll = (content, type) => content.components.filter((c) => c.type === type);

test('the overview is rendered exactly as sent, in every language', async () => {
  const { gladys } = await setup();
  for (const language of ['en', 'fr', 'de', 'es']) {
    // [] = nothing the core would drop, truncate or trim to the content budget.
    assert.deepEqual(validateWidgetContent(await getContent(gladys, { language })), []);
  }
});

test('the overview shows the counts, the next events and the shopping list', async () => {
  const { gladys } = await setup();
  const content = await getContent(gladys, { language: 'fr' });
  assert.deepEqual(
    findAll(content, 'value').map((tile) => tile.value),
    [2, 2, 2],
  );
  const [events] = findAll(content, 'card-list');
  assert.deepEqual(
    events.items.map((item) => [item.title, item.subtitle]),
    [
      ['Dentiste', '14:30 · Cabinet du Dr Roux'],
      ['Anniversaire de Léa', 'mer. 2 déc.'],
    ],
  );
  const [body] = findAll(content, 'text');
  assert.equal(body.text.fr, 'Courses : Lait, Œufs (12)');
  assert.equal(body.text.en, 'Courses: Lait, Œufs (12)');
});

test('the widget settings can pick another list', async () => {
  const { gladys } = await setup();
  const content = await getContent(gladys, {
    settings: { list: 'ext:test-integration:list:102' },
  });
  const [body] = findAll(content, 'text');
  assert.equal(body.text.en, 'À faire: Nothing left');
  const add = findAll(content, 'button').find((b) => b.action.key === OVERVIEW_ACTIONS.ADD_ITEM);
  assert.equal(add.action.params.list, 'ext:test-integration:list:102');
});

test('without any event, the overview says so', async () => {
  const { gladys, familyWall, service } = await setup();
  familyWall.data.events = [];
  await service.refresh();
  const content = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(findAll(content, 'card-list').length, 0);
  assert.ok(findAll(content, 'text').some((text) => text.text.en === TEXTS.noUpcomingEvent.en));
});

test('not configured: the overview tells what to do', async () => {
  const { gladys } = await setup({ config: {} });
  const content = await getContent(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.deepEqual(content.components[0].text, TEXTS.missingCredentials);
});

test('wrong password: the overview says it', async () => {
  const { gladys } = await setup({ config: { email: 'alice@example.com', password: 'nope' } });
  const content = await getContent(gladys);
  assert.deepEqual(content.components[0].text, TEXTS.authFailed);
});

test('the "add" button adds the typed item to the shown list', async () => {
  const { gladys, familyWall } = await setup();
  const content = await getContent(gladys);
  const add = findAll(content, 'button').find((b) => b.action.key === OVERVIEW_ACTIONS.ADD_ITEM);
  const ack = await gladys.fake.widgetAction(
    FAMILY_OVERVIEW_WIDGET,
    add.action.key,
    add.action.params,
    { settings: {}, values: { item: 'Confiture' } },
  );
  assert.equal(ack.success, true, ack.error);
  assert.equal(ack.data.message.fr, '« Confiture » ajouté');
  assert.ok(ack.data.message.en.length <= 200);
  assert.ok(familyWall.list(SHOPPING_LIST_ID).items.some((item) => item.text === 'Confiture'));
  assert.ok(!familyWall.list(TODO_LIST_ID).items.length, 'only the shown list');
  assert.equal(gladys.fake.sceneEvents.length, 0, 'our own change fires no trigger');
});

test('the "add" button refuses to run without the typed item (older Gladys)', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.widgetAction(FAMILY_OVERVIEW_WIDGET, OVERVIEW_ACTIONS.ADD_ITEM, {
    list: 'ext:test-integration:list:101',
  });
  assert.equal(ack.success, false);
});

test('the "refresh" button reads FamilyWall again', async () => {
  const { gladys, familyWall } = await setup();
  const before = familyWall.endpoints('taskgettasklists').length;
  const ack = await gladys.fake.widgetAction(FAMILY_OVERVIEW_WIDGET, OVERVIEW_ACTIONS.REFRESH, {});
  assert.equal(ack.success, true, ack.error);
  assert.equal(familyWall.endpoints('taskgettasklists').length, before + 1);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.widgetAction(FAMILY_OVERVIEW_WIDGET, 'self_destruct', {});
  assert.equal(ack.success, false);
});

test('the widget is nudged when the FamilyWall data changes, not otherwise', async () => {
  const { gladys, familyWall, service } = await setup();
  const before = gladys.fake.widgetRefreshes.length;
  await service.refresh();
  assert.equal(gladys.fake.widgetRefreshes.length, before, 'nothing changed');
  familyWall.list(SHOPPING_LIST_ID).items[0].complete = 'true';
  await service.refresh();
  assert.deepEqual(gladys.fake.widgetRefreshes.slice(before), [FAMILY_OVERVIEW_WIDGET]);
});
