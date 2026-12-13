'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const Thread = require('../Models/Thread');

module.exports = function (app) {

  // ==========================================
  // THREAD ROUTES
  // ==========================================

  app.route('/api/threads/:board')

    // TEST 1: Create a new thread
    .post(async function (req, res) {
      try {
        const board = req.params.board;
        const { text, delete_password } = req.body;

        if (
          typeof text !== 'string' ||
          !text.trim() ||
          typeof delete_password !== 'string' ||
          !delete_password
        ) {
          return res.status(400).send('Missing required fields');
        }

        const hashedPassword = await bcrypt.hash(
          delete_password,
          12
        );

        const now = new Date();

        const newThread = new Thread({
          board: board,
          text: text,
          created_on: now,
          bumped_on: now,
          reported: false,
          delete_password: hashedPassword,
          replies: []
        });

        await newThread.save();

        res.redirect('/b/' + encodeURIComponent(board) + '/');

      } catch (error) {
        console.error('Create thread error:', error.message);
        res.status(500).send('Server error');
      }
    })

    // TEST 2: Get 10 most recently bumped threads
    .get(async function (req, res) {
      try {
        const board = req.params.board;

        const threads = await Thread.find({ board: board })
          .sort({ bumped_on: -1 })
          .limit(10)
          .lean();

        const result = threads.map(thread => {

          const recentReplies = thread.replies
            .slice()
            .sort((a, b) =>
              new Date(b.created_on) - new Date(a.created_on)
            )
            .slice(0, 3)
            .map(reply => ({
              _id: reply._id,
              text: reply.text,
              created_on: reply.created_on
            }));

          return {
            _id: thread._id,
            text: thread.text,
            created_on: thread.created_on,
            bumped_on: thread.bumped_on,
            replies: recentReplies,
            replycount: thread.replies.length
          };
        });

        res.json(result);

      } catch (error) {
        console.error('Get threads error:', error.message);
        res.status(500).send('Server error');
      }
    })

    // TEST 3 AND 4: Delete a thread
    .delete(async function (req, res) {
      try {
        const board = req.params.board;
        const { thread_id, delete_password } = req.body;

        if (!mongoose.isValidObjectId(thread_id)) {
          return res.status(400).send('Invalid thread ID');
        }

        if (typeof delete_password !== 'string') {
          return res.send('incorrect password');
        }

        const thread = await Thread.findOne({
          _id: thread_id,
          board: board
        });

        if (!thread) {
          return res.status(404).send('Thread not found');
        }

        const passwordMatches = await bcrypt.compare(
          delete_password,
          thread.delete_password
        );

        if (!passwordMatches) {
          return res.send('incorrect password');
        }

        await Thread.deleteOne({
          _id: thread_id,
          board: board
        });

        res.send('success');

      } catch (error) {
        console.error('Delete thread error:', error.message);
        res.status(500).send('Server error');
      }
    })

    // TEST 5: Report a thread
    .put(async function (req, res) {
      try {
        const board = req.params.board;
        const { thread_id } = req.body;

        if (!mongoose.isValidObjectId(thread_id)) {
          return res.status(400).send('Invalid thread ID');
        }

        const thread = await Thread.findOneAndUpdate(
          {
            _id: thread_id,
            board: board
          },
          {
            $set: { reported: true }
          },
          {
            new: true
          }
        );

        if (!thread) {
          return res.status(404).send('Thread not found');
        }

        res.send('reported');

      } catch (error) {
        console.error('Report thread error:', error.message);
        res.status(500).send('Server error');
      }
    });


  // ==========================================
  // REPLY ROUTES
  // ==========================================

  app.route('/api/replies/:board')

    // TEST 6: Create a new reply
    .post(async function (req, res) {
      try {
        const board = req.params.board;

        const {
          thread_id,
          text,
          delete_password
        } = req.body;

        if (
          !mongoose.isValidObjectId(thread_id) ||
          typeof text !== 'string' ||
          !text.trim() ||
          typeof delete_password !== 'string' ||
          !delete_password
        ) {
          return res.status(400).send('Missing or invalid fields');
        }

        const thread = await Thread.findOne({
          _id: thread_id,
          board: board
        });

        if (!thread) {
          return res.status(404).send('Thread not found');
        }

        const hashedPassword = await bcrypt.hash(
          delete_password,
          12
        );

        const now = new Date();

        thread.replies.push({
          text: text,
          created_on: now,
          delete_password: hashedPassword,
          reported: false
        });

        thread.bumped_on = now;

        await thread.save();

        res.redirect(
          '/b/' +
          encodeURIComponent(board) +
          '/' +
          thread_id
        );

      } catch (error) {
        console.error('Create reply error:', error.message);
        res.status(500).send('Server error');
      }
    })

    // TEST 7: Get one thread with all replies
    .get(async function (req, res) {
      try {
        const board = req.params.board;
        const thread_id = req.query.thread_id;

        if (!mongoose.isValidObjectId(thread_id)) {
          return res.status(400).send('Invalid thread ID');
        }

        const thread = await Thread.findOne({
          _id: thread_id,
          board: board
        }).lean();

        if (!thread) {
          return res.status(404).send('Thread not found');
        }

        const result = {
          _id: thread._id,
          text: thread.text,
          created_on: thread.created_on,
          bumped_on: thread.bumped_on,

          replies: thread.replies.map(reply => ({
            _id: reply._id,
            text: reply.text,
            created_on: reply.created_on
          }))
        };

        res.json(result);

      } catch (error) {
        console.error('Get replies error:', error.message);
        res.status(500).send('Server error');
      }
    })

    // TEST 8 AND 9: Delete a reply
    .delete(async function (req, res) {
      try {
        const board = req.params.board;

        const {
          thread_id,
          reply_id,
          delete_password
        } = req.body;

        if (
          !mongoose.isValidObjectId(thread_id) ||
          !mongoose.isValidObjectId(reply_id)
        ) {
          return res.status(400).send('Invalid ID');
        }

        if (typeof delete_password !== 'string') {
          return res.send('incorrect password');
        }

        const thread = await Thread.findOne({
          _id: thread_id,
          board: board
        });

        if (!thread) {
          return res.status(404).send('Thread not found');
        }

        const reply = thread.replies.id(reply_id);

        if (!reply) {
          return res.status(404).send('Reply not found');
        }

        const passwordMatches = await bcrypt.compare(
          delete_password,
          reply.delete_password
        );

        if (!passwordMatches) {
          return res.send('incorrect password');
        }

        reply.text = '[deleted]';

        await thread.save();

        res.send('success');

      } catch (error) {
        console.error('Delete reply error:', error.message);
        res.status(500).send('Server error');
      }
    })

    // TEST 10: Report a reply
    .put(async function (req, res) {
      try {
        const board = req.params.board;

        const {
          thread_id,
          reply_id
        } = req.body;

        if (
          !mongoose.isValidObjectId(thread_id) ||
          !mongoose.isValidObjectId(reply_id)
        ) {
          return res.status(400).send('Invalid ID');
        }

        const thread = await Thread.findOne({
          _id: thread_id,
          board: board
        });

        if (!thread) {
          return res.status(404).send('Thread not found');
        }

        const reply = thread.replies.id(reply_id);

        if (!reply) {
          return res.status(404).send('Reply not found');
        }

        reply.reported = true;

        await thread.save();

        res.send('reported');

      } catch (error) {
        console.error('Report reply error:', error.message);
        res.status(500).send('Server error');
      }
    });

};