package com.wotori.ekzaspace;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.widget.*;
import java.io.IOException;
import java.io.InputStream;
import java.util.function.Consumer;
import static android.view.ViewGroup.LayoutParams.*;

final class LocalLibrary extends ScrollView {
    private static final int MINT = 0xff92f3d9, WHITE = 0xfff9faff, PALE = 0xffc7d2e8;

    LocalLibrary(Context context) {
        super(context);
    }

    void populate(String last, Consumer<LocalWorld> open, Runnable online) {
        Context context = getContext();
        removeAllViews();
        boolean wide = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        setFillViewport(true);
        setBackground(new GradientDrawable(GradientDrawable.Orientation.TR_BL, new int[]{0xff20294b, 0xff0a1020}));
        LinearLayout stack = new LinearLayout(context);
        stack.setOrientation(LinearLayout.VERTICAL);
        stack.setGravity(Gravity.CENTER_VERTICAL);
        stack.setPadding(dp(20), dp(wide ? 10 : 24), dp(20), dp(wide ? 10 : 24));
        addView(stack, new ScrollView.LayoutParams(MATCH_PARENT, WRAP_CONTENT));
        TextView brand = label("EKZA SPACE", 13, MINT, true);
        brand.setLetterSpacing(0.16f);
        stack.addView(brand);
        TextView heading = label(context.getString(R.string.local_title), wide ? 26 : 35, WHITE, true);
        heading.setPadding(0, dp(wide ? 3 : 16), 0, 0);
        stack.addView(heading);
        TextView detail = label(context.getString(R.string.local_subtitle), 15, PALE, false);
        detail.setPadding(0, 0, 0, dp(wide ? 8 : 20));
        stack.addView(detail);
        LinearLayout cards = new LinearLayout(context);
        cards.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        int height = wide ? 141 : Math.max(119, Math.min(166, (int) (getResources().getConfiguration().screenHeightDp * 0.19)));
        for (LocalWorld world : LocalWorld.values()) {
            FrameLayout card = new FrameLayout(context);
            card.setBackground(surface(0xff192235));
            card.setClipToOutline(true);
            try (InputStream input = context.getAssets().open(world.id + ".jpg")) {
                ImageView image = new ImageView(context);
                image.setImageBitmap(BitmapFactory.decodeStream(input));
                image.setScaleType(ImageView.ScaleType.CENTER_CROP);
                card.addView(image, new FrameLayout.LayoutParams(dp(wide ? 182 : 251), MATCH_PARENT, Gravity.END));
            } catch (IOException ignored) { /* Text stays usable without a cover. */ }
            LinearLayout words = new LinearLayout(context);
            words.setOrientation(LinearLayout.VERTICAL);
            words.setGravity(Gravity.CENTER_VERTICAL);
            words.setPadding(dp(17), 0, dp(8), 0);
            words.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                    new int[]{0xff141e32, 0xe5162036, 0x05162130, 0x00162134}));
            if (world.id.equals(last)) words.addView(label(context.getString(R.string.local_continue), 10, MINT, true));
            String title = context.getString(world == LocalWorld.CHESS ? R.string.chess_title
                    : world == LocalWorld.PIANO ? R.string.piano_title : R.string.math_title);
            String description = context.getString(world == LocalWorld.CHESS ? R.string.chess_detail
                    : world == LocalWorld.PIANO ? R.string.piano_detail : R.string.math_detail);
            words.addView(label(title, 22, WHITE, true));
            words.addView(label(description, 14, PALE, false));
            card.addView(words, new FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT));
            card.setOnClickListener(v -> open.accept(world));
            card.setFocusable(true);
            card.setContentDescription(title + ". " + description);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(wide ? 0 : MATCH_PARENT, dp(height), wide ? 1 : 0);
            if (wide && world.ordinal() > 0) lp.setMarginStart(dp(12));
            lp.bottomMargin = dp(wide ? 9 : 14);
            cards.addView(card, lp);
        }
        stack.addView(cards, new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT));
        LinearLayout link = new LinearLayout(context);
        link.setOrientation(LinearLayout.VERTICAL);
        link.setBackground(surface(0xff1a2539));
        link.setPadding(dp(17), dp(10), dp(17), dp(10));
        link.addView(label(context.getString(R.string.local_online) + "   ›", 17, WHITE, true));
        link.addView(label(context.getString(R.string.local_internet), 13, PALE, false));
        link.setFocusable(true);
        link.setOnClickListener(v -> online.run());
        stack.addView(link);
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private GradientDrawable surface(int color) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(19));
        bg.setStroke(dp(1), 0x20ffffff);
        return bg;
    }
    private TextView label(String name, int size, int color, boolean bold) {
        TextView text = new TextView(getContext());
        text.setText(name);
        text.setTextSize(size);
        text.setTextColor(color);
        if (bold) text.setTypeface(Typeface.DEFAULT_BOLD);
        return text;
    }
}
