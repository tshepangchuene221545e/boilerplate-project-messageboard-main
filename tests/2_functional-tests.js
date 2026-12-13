'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const assert = chai.assert;

const server = require('../server');
const Thread = require('../Models/Thread');

chai.use(chaiHttp);

suite('Functional Tests', function () {

  this.timeout(20000);

  // Use a unique board for each test run.
  const board = 'testboard_' + Date.now();

  const threadPassword = 'ThreadPassword123';
  const replyPassword = 'ReplyPassword123';

  let threadId;
  let replyId;

  // Helper function for HTTP requests.
  function request(method, path, data) {

    return new Promise(function (resolve, reject) {

      let req = chai.request(server)[method](path);

      // Prevent SuperAgent from following redirects.
      if (method === 'post') {
        req = req.redirects(0);
      }

      if (data) {
        req = req.send(data);
      }

      req.end(function (err, res) {

        // A 302 redirect is expected after POST.
        if (res && res.status === 302) {
          return resolve(res);
        }

        if (err) {
          return reject(err);
        }

        resolve(res);

      });

    });

  }

  // ==========================================
  // TEST 1: CREATE A NEW THREAD
  // ==========================================

  test('Creating a new thread', async function () {

    const res = await request(
      'post',
      '/api/threads/' + board,
      {
        text: 'This is a test thread',
        delete_password: threadPassword
      }
    );

    assert.equal(res.status, 302);

    // Retrieve the newly created thread.
    const getRes = await request(
      'get',
      '/api/threads/' + board
    );

    assert.equal(getRes.status, 200);
    assert.isArray(getRes.body);
    assert.isAbove(getRes.body.length, 0);

    threadId = getRes.body[0]._id;

    assert.isString(threadId);
    assert.equal(
      getRes.body[0].text,
      'This is a test thread'
    );

  });


  // ==========================================
  // TEST 2: VIEW 10 MOST RECENT THREADS
  // ==========================================

  test(
    'Viewing the 10 most recent threads with 3 replies each',
    async function () {

      const res = await request(
        'get',
        '/api/threads/' + board
      );

      assert.equal(res.status, 200);
      assert.isArray(res.body);

      assert.isAtMost(res.body.length, 10);

      assert.isAbove(res.body.length, 0);

      res.body.forEach(function (thread) {

        assert.property(thread, '_id');
        assert.property(thread, 'text');
        assert.property(thread, 'created_on');
        assert.property(thread, 'bumped_on');
        assert.property(thread, 'replies');
        assert.property(thread, 'replycount');

        assert.isArray(thread.replies);

        assert.isAtMost(thread.replies.length, 3);

        assert.notProperty(
          thread,
          'delete_password'
        );

        assert.notProperty(
          thread,
          'reported'
        );

        thread.replies.forEach(function (reply) {

          assert.notProperty(
            reply,
            'delete_password'
          );

          assert.notProperty(
            reply,
            'reported'
          );

        });

      });

    }
  );


  // ==========================================
  // TEST 3: INCORRECT THREAD PASSWORD
  // ==========================================

  test(
    'Deleting a thread with incorrect password',
    async function () {

      const res = await request(
        'delete',
        '/api/threads/' + board,
        {
          thread_id: threadId,
          delete_password: 'WrongPassword123'
        }
      );

      assert.equal(res.status, 200);

      assert.equal(
        res.text,
        'incorrect password'
      );

      // Verify that the thread still exists.
      const thread = await Thread.findById(threadId);

      assert.isNotNull(thread);

    }
  );


  // ==========================================
  // TEST 4: CORRECT THREAD PASSWORD
  // ==========================================

  test(
    'Deleting a thread with correct password',
    async function () {

      const res = await request(
        'delete',
        '/api/threads/' + board,
        {
          thread_id: threadId,
          delete_password: threadPassword
        }
      );

      assert.equal(res.status, 200);

      assert.equal(
        res.text,
        'success'
      );

      // Verify that the thread was deleted.
      const thread = await Thread.findById(threadId);

      assert.isNull(thread);

    }
  );


  // ==========================================
  // TEST 5: REPORT A THREAD
  // ==========================================

  test('Reporting a thread', async function () {

    // Create a new thread for the remaining tests.
    const createRes = await request(
      'post',
      '/api/threads/' + board,
      {
        text: 'Thread for reporting and replies',
        delete_password: threadPassword
      }
    );

    assert.equal(createRes.status, 302);

    // Retrieve its ID.
    const getRes = await request(
      'get',
      '/api/threads/' + board
    );

    assert.equal(getRes.status, 200);
    assert.isAbove(getRes.body.length, 0);

    threadId = getRes.body[0]._id;

    // Report the thread.
    const reportRes = await request(
      'put',
      '/api/threads/' + board,
      {
        thread_id: threadId
      }
    );

    assert.equal(reportRes.status, 200);

    assert.equal(
      reportRes.text,
      'reported'
    );

    //  report status in MongoDB.
    const thread = await Thread.findById(threadId);

    assert.isNotNull(thread);
    assert.isTrue(thread.reported);

  });


  // ==========================================
  // TEST 6: CREATE A NEW REPLY
  // ==========================================

  test('Creating a new reply', async function () {

    const res = await request(
      'post',
      '/api/replies/' + board,
      {
        thread_id: threadId,
        text: 'This is a test reply',
        delete_password: replyPassword
      }
    );

    assert.equal(res.status, 302);

    // Retrieve the reply ID.
    const getRes = await request(
      'get',
      '/api/replies/' +
        board +
        '?thread_id=' +
        threadId
    );

    assert.equal(getRes.status, 200);

    assert.isArray(getRes.body.replies);

    assert.isAbove(
      getRes.body.replies.length,
      0
    );

    replyId = getRes.body.replies[0]._id;

    assert.isString(replyId);

    assert.equal(
      getRes.body.replies[0].text,
      'This is a test reply'
    );

  });


  // ==========================================
  // TEST 7: VIEW THREAD WITH ALL REPLIES
  // ==========================================

  test(
    'Viewing a single thread with all replies',
    async function () {

      const res = await request(
        'get',
        '/api/replies/' +
          board +
          '?thread_id=' +
          threadId
      );

      assert.equal(res.status, 200);

      assert.property(res.body, '_id');
      assert.property(res.body, 'text');
      assert.property(res.body, 'created_on');
      assert.property(res.body, 'bumped_on');
      assert.property(res.body, 'replies');

      assert.isArray(res.body.replies);

      assert.isAbove(
        res.body.replies.length,
        0
      );

      assert.notProperty(
        res.body,
        'delete_password'
      );

      assert.notProperty(
        res.body,
        'reported'
      );

      res.body.replies.forEach(function (reply) {

        assert.property(reply, '_id');
        assert.property(reply, 'text');
        assert.property(reply, 'created_on');

        assert.notProperty(
          reply,
          'delete_password'
        );

        assert.notProperty(
          reply,
          'reported'
        );

      });

    }
  );


  // ==========================================
  // TEST 8: INCORRECT REPLY PASSWORD
  // ==========================================

  test(
    'Deleting a reply with incorrect password',
    async function () {

      const res = await request(
        'delete',
        '/api/replies/' + board,
        {
          thread_id: threadId,
          reply_id: replyId,
          delete_password: 'WrongPassword123'
        }
      );

      assert.equal(res.status, 200);

      assert.equal(
        res.text,
        'incorrect password'
      );

      // Verify that the reply was not deleted.
      const thread = await Thread.findById(threadId);

      const reply = thread.replies.id(replyId);

      assert.isNotNull(reply);

      assert.equal(
        reply.text,
        'This is a test reply'
      );

    }
  );


  // ==========================================
  // TEST 9: CORRECT REPLY PASSWORD
  // ==========================================

  test(
    'Deleting a reply with correct password',
    async function () {

      const res = await request(
        'delete',
        '/api/replies/' + board,
        {
          thread_id: threadId,
          reply_id: replyId,
          delete_password: replyPassword
        }
      );

      assert.equal(res.status, 200);

      assert.equal(
        res.text,
        'success'
      );

      // Verify that the reply text was replaced.
      const thread = await Thread.findById(threadId);

      const reply = thread.replies.id(replyId);

      assert.isNotNull(reply);

      assert.equal(
        reply.text,
        '[deleted]'
      );

    }
  );


  // ==========================================
  // TEST 10: REPORT A REPLY
  // ==========================================

  test('Reporting a reply', async function () {

    const res = await request(
      'put',
      '/api/replies/' + board,
      {
        thread_id: threadId,
        reply_id: replyId
      }
    );

    assert.equal(res.status, 200);

    assert.equal(
      res.text,
      'reported'
    );

    // Verify the report status in MongoDB.
    const thread = await Thread.findById(threadId);

    const reply = thread.replies.id(replyId);

    assert.isNotNull(reply);

    assert.isTrue(reply.reported);

  });


  // ==========================================
  // CLEAN UP TEST DATA
  // ==========================================

  suiteTeardown(async function () {

    await Thread.deleteMany({
      board: board
    });

  });

});