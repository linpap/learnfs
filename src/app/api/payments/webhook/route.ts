import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyWebhookSignature } from '@/lib/instamojo/verify-signature';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const payload: Record<string, string> = {};

    formData.forEach((value, key) => {
      payload[key] = value.toString();
    });

    const {
      payment_id,
      payment_request_id,
      status,
      mac,
    } = payload;

    // Verify MAC signature
    if (!verifyWebhookSignature(payload, mac)) {
      console.error('Invalid MAC signature');
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 400 }
      );
    }

    // Only process successful payments
    if (status !== 'Credit') {
      console.log(`Payment ${payment_id} status: ${status} - skipping`);
      return NextResponse.json({ success: true });
    }

    const supabase = createAdminClient();

    const { data: subscriptionEnd, error: activateError } = await supabase.rpc(
      'learnfs_activate_payment',
      {
        p_payment_request_id: payment_request_id,
        p_payment_id: payment_id,
        p_webhook_data: payload,
      }
    );

    if (activateError) {
      console.error('Error activating premium:', activateError);
      return NextResponse.json(
        { error: 'Failed to activate premium' },
        { status: 500 }
      );
    }

    if (!subscriptionEnd) {
      console.error('Payment record not found:', payment_request_id);
      return NextResponse.json(
        { error: 'Payment record not found' },
        { status: 404 }
      );
    }

    console.log(`Payment ${payment_request_id} activated until ${subscriptionEnd}`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
