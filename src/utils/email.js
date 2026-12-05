import sgMail from '@sendgrid/mail';
sgMail.setApiKey(process.env.SENDGRID_API_KEY);
export const sendMail = async ({ to, subject, html }) => {
  const msg = {
    to,
    from: 'support@machine-towerbnb.com', // Must be a verified sender in SendGrid
    subject,
    html,
  };

  try {
    await sgMail.send(msg);
    if (process.env.NODE_ENV === 'development') {
      console.log('Email sent successfully');
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('SendGrid API error');
    }
    throw error;
  }
};

