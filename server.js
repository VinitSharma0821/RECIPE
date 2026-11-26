require('dotenv').config();

const path = require('path');
const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const methodOverride = require('method-override');
const connectDB = require('./config/database');
const { extractUserFromToken } = require('./middleware/auth');
const routes = require('./routes');
const User = require('./models/User');
const { ROLES } = require('./constants/roles');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(
  methodOverride((req) => {
    if (req.body && typeof req.body === 'object' && req.body._method) {
      return req.body._method;
    }
    return undefined;
  })
);
app.use(extractUserFromToken);

// async function setDemoVinitUser(req, res, next) {
//   if (process.env.DEMO_USER !== 'vinit') return next();
//
//   const user = await User.findOne({ username: 'vinit' }).select('-password');
//   if (!user) return next();
//
//   req.user = {
//     id: user._id.toString(),
//     username: user.username,
//     displayName: user.publicName(),
//     role: user.role,
//     record: user,
//   };
//   res.locals.user = req.user;
//   next();
// }
//
// app.use(setDemoVinitUser);

app.use((req, res, next) => {
  res.locals.user = req.user || null;
  res.locals.demoMode = process.env.DEMO_USER === 'vinit';
  res.locals.message = req.query.message || null;
  res.locals.error = req.query.error || null;
  next();
});

app.use('/', routes);

app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Page not found',
    message: 'We could not find that page. It may have been eaten.',
  });
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).render('error', {
    title: 'Kitchen trouble',
    message: 'Something went wrong in the kitchen. Please try again soon.',
  });
});

const PORT = process.env.PORT || 3000;

connectDB()
  .then(async () => {
    if (process.env.DEMO_USER === 'vinit') {
      let demoUser = await User.findOne({ username: 'vinit' });
      if (!demoUser) {
        demoUser = await User.create({
          username: 'vinit',
          password: 'demo-only-not-used',
          role: ROLES.ADMIN,
        });
      } else {
        await User.updateOne(
          { _id: demoUser._id },
          {
            $unset: { email: '', displayName: '' },
            $set: { role: ROLES.ADMIN },
          }
        );
        demoUser = await User.findById(demoUser._id);
      }
      console.log(`Demo mode enabled for ${demoUser.publicName()}`);
    }

    app.listen(PORT, () => {
      console.log(`Savory is serving at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Could not connect to MongoDB:', error.message);
    process.exit(1);
  });

module.exports = app;
